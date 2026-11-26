/**
 * State of the quarters and the write path: reports, rate limits, consensus.
 */

import { CONFIRMATIONS_NEEDED, REPORT_WINDOW, evaluatePending } from "@/lib/consensus";
import type { ReportLike } from "@/lib/consensus";
import { QUARTERS } from "@/lib/quarters";
import { HOUR, MINUTE } from "@/lib/time";
import type {
  FeedEvent,
  PowerStatus,
  QuarterState,
  ReportKind,
  ReportOutcome,
  Source,
} from "@/lib/types";
import { STATE_LOCK, toMs, toParam } from "./db";
import type { Db } from "./db";

/** Rate limits for reports made by people. */
export const LIMITS = {
  /** Same reporter, same quarter, same kind: one report per this time. */
  sameReportEvery: 10 * MINUTE,
  /** Reports per reporter per hour. */
  perReporterPerHour: 10,
  /**
   * Reports per IP address per hour. Deliberately loose: mobile carriers put
   * many subscribers behind one address.
   */
  perIpPerHour: 60,
};

export class RateLimitError extends Error {
  constructor(
    public readonly reason: "same-report" | "reporter" | "ip",
    public readonly retryAfterSeconds: number,
  ) {
    super(`Rate limit: ${reason}`);
  }
}

interface Context {
  status: PowerStatus;
  since: number | null;
  reports: ReportLike[];
}

async function readContexts(db: Db, now: number): Promise<Map<string, Context>> {
  const [open, closed, recent] = await Promise.all([
    db.query("select quarter, started_at from outages where ended_at is null"),
    db.query(
      "select quarter, max(ended_at) as ended_at from outages where ended_at is not null group by quarter",
    ),
    db.query(
      "select quarter, kind, reporter, created_at from reports where created_at > $1::timestamptz",
      [toParam(now - REPORT_WINDOW)],
    ),
  ]);

  const contexts = new Map<string, Context>(
    QUARTERS.map((quarter) => [quarter.slug, { status: "on", since: null, reports: [] }]),
  );
  for (const row of closed) {
    const context = contexts.get(row.quarter as string);
    if (context) context.since = toMs(row.ended_at);
  }
  for (const row of open) {
    const context = contexts.get(row.quarter as string);
    if (context) {
      context.status = "off";
      context.since = toMs(row.started_at);
    }
  }
  for (const row of recent) {
    contexts.get(row.quarter as string)?.reports.push({
      kind: row.kind as ReportKind,
      reporter: row.reporter as string,
      at: toMs(row.created_at),
    });
  }
  return contexts;
}

function toState(slug: string, context: Context, now: number): QuarterState {
  const { pending } = evaluatePending(context.status, context.since, context.reports, now);
  return { slug, status: context.status, since: context.since, pending };
}

/** Current state of every quarter. */
export async function readStates(db: Db, now: number): Promise<QuarterState[]> {
  const contexts = await readContexts(db, now);
  return QUARTERS.map((quarter) => toState(quarter.slug, contexts.get(quarter.slug)!, now));
}

export async function insertEvent(
  db: Db,
  event: Omit<FeedEvent, "id">,
): Promise<void> {
  await db.query(
    "insert into events (type, quarter, kind, source, at) values ($1, $2, $3, $4, $5::timestamptz)",
    [event.type, event.quarter, event.kind, event.source, toParam(event.at)],
  );
}

/** Change the status of a quarter: open an outage or close the open one. */
async function flip(db: Db, quarter: string, kind: ReportKind, at: number, source: Source) {
  if (kind === "cut") {
    await db.query("insert into outages (quarter, started_at) values ($1, $2::timestamptz)", [
      quarter,
      toParam(at),
    ]);
  } else {
    await db.query(
      "update outages set ended_at = $2::timestamptz where quarter = $1 and ended_at is null",
      [quarter, toParam(at)],
    );
  }
  await insertEvent(db, { type: "flip", quarter, kind, source, at });
}

async function enforceLimits(db: Db, input: ReportInput): Promise<void> {
  const hourAgo = toParam(input.at - HOUR);

  const same = await db.query(
    `select max(created_at) as last from reports
     where reporter = $1 and quarter = $2 and kind = $3 and created_at > $4::timestamptz`,
    [input.reporter, input.quarter, input.kind, toParam(input.at - LIMITS.sameReportEvery)],
  );
  if (same[0]?.last) {
    const wait = toMs(same[0].last) + LIMITS.sameReportEvery - input.at;
    throw new RateLimitError("same-report", Math.max(1, Math.ceil(wait / 1000)));
  }

  const byReporter = await db.query(
    "select count(*)::int as n, min(created_at) as oldest from reports where reporter = $1 and created_at > $2::timestamptz",
    [input.reporter, hourAgo],
  );
  if ((byReporter[0].n as number) >= LIMITS.perReporterPerHour) {
    const wait = toMs(byReporter[0].oldest) + HOUR - input.at;
    throw new RateLimitError("reporter", Math.max(1, Math.ceil(wait / 1000)));
  }

  if (input.ip) {
    const byIp = await db.query(
      "select count(*)::int as n, min(created_at) as oldest from reports where ip = $1 and created_at > $2::timestamptz",
      [input.ip, hourAgo],
    );
    if ((byIp[0].n as number) >= LIMITS.perIpPerHour) {
      const wait = toMs(byIp[0].oldest) + HOUR - input.at;
      throw new RateLimitError("ip", Math.max(1, Math.ceil(wait / 1000)));
    }
  }
}

export interface ReportInput {
  quarter: string;
  kind: ReportKind;
  /** Opaque identifier of the reporter (already hashed). */
  reporter: string;
  /** Hashed IP address, when known. */
  ip?: string;
  source: Source;
  at: number;
}

/**
 * Record one report and apply the consensus rule.
 *  - "agrees": the report matches the current status; nothing changes.
 *  - "pending": the report announces a change and waits for more reporters.
 *  - "flipped": enough distinct reporters agree; the status changed.
 */
export async function submitReport(
  db: Db,
  input: ReportInput,
): Promise<{ outcome: ReportOutcome; state: QuarterState }> {
  return db.tx(async (tx) => {
    await tx.query("select pg_advisory_xact_lock($1)", [STATE_LOCK]);
    if (input.source === "user") await enforceLimits(tx, input);

    await tx.query(
      "insert into reports (quarter, kind, reporter, ip, source, created_at) values ($1, $2, $3, $4, $5, $6::timestamptz)",
      [input.quarter, input.kind, input.reporter, input.ip ?? null, input.source, toParam(input.at)],
    );
    await insertEvent(tx, {
      type: "report",
      quarter: input.quarter,
      kind: input.kind,
      source: input.source,
      at: input.at,
    });

    const context = (await readContexts(tx, input.at)).get(input.quarter)!;
    const agrees = (input.kind === "cut") === (context.status === "off");
    if (agrees) return { outcome: "agrees", state: toState(input.quarter, context, input.at) };

    const result = evaluatePending(context.status, context.since, context.reports, input.at);
    if (!result.reached || result.earliest === null) {
      return { outcome: "pending", state: toState(input.quarter, context, input.at) };
    }

    // The change is dated at the first report that announced it.
    await flip(tx, input.quarter, input.kind, result.earliest, input.source);
    return {
      outcome: "flipped",
      state: {
        slug: input.quarter,
        status: input.kind === "cut" ? "off" : "on",
        since: result.earliest,
        pending: null,
      },
    };
  });
}

export { CONFIRMATIONS_NEEDED };
