/**
 * Demo simulator. It invents outages so that the demo is alive without real
 * reporters. Every row it writes has source = 'sim'.
 *
 * It keeps no timer: each call replays the time since the last call, step by
 * step, with a deterministic random function. This works the same in a long
 * running server and in serverless functions.
 */

import { CONFIRMATIONS_NEEDED, REPORT_WINDOW } from "@/lib/consensus";
import { QUARTERS, ZONES } from "@/lib/quarters";
import { DAY, HOUR, MINUTE, localHour } from "@/lib/time";
import type { FeedEvent, ReportKind } from "@/lib/types";
import { STATE_LOCK, toMs, toParam } from "./db";
import type { Db } from "./db";
import { readStates, submitReport } from "./store";

const STEP = 30_000;
const STEPS_PER_DAY = DAY / STEP;
/** History created on the first run. */
const HISTORY = 14 * DAY;
/** Only recent simulated changes go to the live feed. */
const FEED_HORIZON = 3 * HOUR;
const MIN_OUTAGE = 20 * MINUTE;
/** Chance per step that an outage ends, once it is older than MIN_OUTAGE. */
const END_CHANCE = 1 / 110;
/** Mean number of isolated cuts per quarter per day, before the hour factor. */
const CUTS_PER_DAY = 0.9;
/** Mean number of load-shedding rounds per zone per day, before the hour factor. */
const ROUNDS_PER_ZONE_PER_DAY = 0.6;
/** Share of the lit quarters of a zone that a load-shedding round cuts. */
const ROUND_REACH = 0.55;
/** The simulated neighbour confirms a visitor's report after this delay. */
const NEIGHBOUR_DELAY = 6_000;
export const NEIGHBOUR = "sim:neighbour";
const EVENT_RETENTION = 2 * DAY;

/** Deterministic random number in [0, 1) from three integers. */
export function rand(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b);
  h ^= Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= Math.imul(c + 1, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Cuts are more frequent in the evening peak and in the early morning. */
function hourFactor(hour: number): number {
  if (hour >= 17 && hour <= 20) return 3;
  if (hour >= 5 && hour <= 7) return 1.6;
  if (hour <= 4) return 0.3;
  return 0.8;
}

/** Some quarters are cut more often than others: 0.5 to 1.9. */
const FRAGILITY = QUARTERS.map((_, index) => 0.5 + 1.4 * rand(index, 777, 1));

interface NewOutage {
  quarter: string;
  started_at: string;
  ended_at: string | null;
}

export interface SimPlan {
  /** Outages that were open before the run and end during it. */
  closures: { quarter: string; ended_at: string }[];
  outages: NewOutage[];
  events: Omit<FeedEvent, "id">[];
  reports: { quarter: string; kind: ReportKind; reporter: string; created_at: string }[];
}

/**
 * Replay the steps (fromStep, toStep] and return what must be written.
 * Pure: the same arguments always give the same plan.
 */
export function planSim(
  fromStep: number,
  toStep: number,
  openAtStart: ReadonlyMap<string, number>,
  now: number,
): SimPlan {
  const plan: SimPlan = { closures: [], outages: [], events: [], reports: [] };
  const open = new Map<string, { start: number; created?: NewOutage }>();
  for (const [quarter, start] of openAtStart) open.set(quarter, { start });

  const feedFrom = now - FEED_HORIZON;

  for (let step = fromStep + 1; step <= toStep; step += 1) {
    const t = step * STEP;
    const factor = hourFactor(localHour(t));
    const inFeed = t >= feedFrom;

    const zoneRound = new Set<string>();
    ZONES.forEach((zone, zoneIndex) => {
      const chance = (ROUNDS_PER_ZONE_PER_DAY / STEPS_PER_DAY) * factor;
      if (rand(step, zoneIndex, 11) < chance) zoneRound.add(zone);
    });

    QUARTERS.forEach((quarter, index) => {
      const current = open.get(quarter.slug);
      if (current) {
        if (t - current.start < MIN_OUTAGE || rand(step, index, 23) >= END_CHANCE) return;
        const ended_at = toParam(t);
        if (current.created) current.created.ended_at = ended_at;
        else plan.closures.push({ quarter: quarter.slug, ended_at });
        open.delete(quarter.slug);
        if (inFeed) {
          plan.events.push({ type: "flip", quarter: quarter.slug, kind: "back", source: "sim", at: t });
        }
        return;
      }

      const alone = (CUTS_PER_DAY / STEPS_PER_DAY) * factor * FRAGILITY[index];
      const cut =
        rand(step, index, 37) < alone ||
        (zoneRound.has(quarter.zone) && rand(step, index, 41) < ROUND_REACH);
      if (!cut) return;

      const created: NewOutage = { quarter: quarter.slug, started_at: toParam(t), ended_at: null };
      plan.outages.push(created);
      open.set(quarter.slug, { start: t, created });
      if (inFeed) {
        plan.events.push({ type: "flip", quarter: quarter.slug, kind: "cut", source: "sim", at: t });
      }
    });

    // Ambient reports: now and then someone confirms that a quarter is still cut.
    if (inFeed && open.size > 0 && rand(step, 0, 53) < 0.18) {
      const slugs = [...open.keys()];
      const quarter = slugs[Math.floor(rand(step, 1, 59) * slugs.length)];
      const reporter = `sim:${Math.floor(rand(step, 2, 61) * 1e6)}`;
      plan.reports.push({ quarter, kind: "cut", reporter, created_at: toParam(t) });
      plan.events.push({ type: "report", quarter, kind: "cut", source: "sim", at: t });
    }
  }
  return plan;
}

async function insertJson(db: Db, sql: string, rows: unknown[]): Promise<void> {
  if (rows.length > 0) await db.query(sql, [JSON.stringify(rows)]);
}

async function writePlan(db: Db, plan: SimPlan): Promise<void> {
  await insertJson(
    db,
    `update outages o set ended_at = x.ended_at
     from json_to_recordset($1::text::json) as x(quarter text, ended_at timestamptz)
     where o.quarter = x.quarter and o.ended_at is null`,
    plan.closures,
  );
  await insertJson(
    db,
    `insert into outages (quarter, started_at, ended_at)
     select quarter, started_at, ended_at
     from json_to_recordset($1::text::json) as x(quarter text, started_at timestamptz, ended_at timestamptz)`,
    plan.outages,
  );
  await insertJson(
    db,
    `insert into reports (quarter, kind, reporter, source, created_at)
     select quarter, kind, reporter, 'sim', created_at
     from json_to_recordset($1::text::json) as x(quarter text, kind text, reporter text, created_at timestamptz)`,
    plan.reports,
  );
  await insertJson(
    db,
    `insert into events (type, quarter, kind, source, at)
     select type, quarter, kind, source, at
     from json_to_recordset($1::text::json) as x(type text, quarter text, kind text, source text, at timestamptz)
     order by at`,
    plan.events.map((event) => ({ ...event, at: toParam(event.at) })),
  );
}

/**
 * In the demo, a visitor is alone: nobody would ever confirm their report.
 * A simulated neighbour confirms it after a few seconds, through the same
 * consensus code as a real second reporter.
 */
async function confirmAsNeighbour(db: Db, now: number): Promise<void> {
  for (const state of await readStates(db, now)) {
    const pending = state.pending;
    if (!pending || pending.count >= CONFIRMATIONS_NEEDED) continue;
    const firstReportAt = pending.until - REPORT_WINDOW;
    if (now - firstReportAt < NEIGHBOUR_DELAY) continue;
    await submitReport(db, {
      quarter: state.slug,
      kind: pending.kind,
      reporter: NEIGHBOUR,
      source: "sim",
      at: now,
    });
  }
}

let lastRun = 0;

/** Bring the simulation up to `now`. Cheap to call often. */
export async function advanceSim(db: Db, now: number): Promise<void> {
  if (now - lastRun < 2_000) return;
  lastRun = now;

  await db.tx(async (tx) => {
    await tx.query("select pg_advisory_xact_lock($1)", [STATE_LOCK]);

    const target = Math.floor(now / STEP);
    const meta = await tx.query("select value from meta where key = 'sim_step'");
    const cursor = meta.length > 0 ? Number(meta[0].value) : Math.floor((now - HISTORY) / STEP);

    if (target > cursor) {
      const rows = await tx.query("select quarter, started_at from outages where ended_at is null");
      const open = new Map(rows.map((row) => [row.quarter as string, toMs(row.started_at)]));
      await writePlan(tx, planSim(cursor, target, open, now));
      await tx.query(
        `insert into meta (key, value) values ('sim_step', $1)
         on conflict (key) do update set value = excluded.value`,
        [String(target)],
      );
      await tx.query("delete from events where at < $1::timestamptz", [
        toParam(now - EVENT_RETENTION),
      ]);
    }

    await confirmAsNeighbour(tx, now);
  });
}

/** Test helper: forget the in-process throttle. */
export function resetSimThrottle(): void {
  lastRun = 0;
}
