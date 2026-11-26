import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MINUTE } from "@/lib/time";
import { openDb } from "@/server/db";
import type { Db } from "@/server/db";
import { NEIGHBOUR, advanceSim, planSim, resetSimThrottle } from "@/server/sim";
import { getCityStats, getQuarterDetail, getSnapshot } from "@/server/queries";
import { RateLimitError, readStates, submitReport } from "@/server/store";

// Set TEST_DATABASE_URL to run the same tests against a PostgreSQL server.
const url = process.env.TEST_DATABASE_URL;
const t0 = Date.UTC(2026, 10, 23, 9, 0, 0);

let db: Db;

beforeAll(async () => {
  db = await openDb({ url });
  await db.exec("truncate reports, outages, events, meta restart identity");
});
afterAll(async () => {
  await db.close();
});

const stateOf = async (slug: string, now: number) =>
  (await readStates(db, now)).find((state) => state.slug === slug)!;

describe("submitReport", () => {
  it("keeps a single report pending", async () => {
    const result = await submitReport(db, { quarter: "isotry", kind: "cut", reporter: "a", source: "user", at: t0 });
    expect(result.outcome).toBe("pending");
    expect(result.state).toMatchObject({ status: "on", pending: { kind: "cut", count: 1, needed: 2 } });
  });

  it("refuses the same report from the same reporter too soon", async () => {
    const again = submitReport(db, { quarter: "isotry", kind: "cut", reporter: "a", source: "user", at: t0 + MINUTE });
    await expect(again).rejects.toBeInstanceOf(RateLimitError);
    await expect(again).rejects.toMatchObject({ reason: "same-report", retryAfterSeconds: 540 });
  });

  it("cuts the quarter when a second reporter confirms, dated at the first report", async () => {
    const result = await submitReport(db, { quarter: "isotry", kind: "cut", reporter: "b", source: "user", at: t0 + 2 * MINUTE });
    expect(result.outcome).toBe("flipped");
    expect(result.state).toMatchObject({ status: "off", since: t0, pending: null });
    expect(await stateOf("isotry", t0 + 2 * MINUTE)).toMatchObject({ status: "off", since: t0 });
  });

  it("treats a matching report as an agreement", async () => {
    const result = await submitReport(db, { quarter: "isotry", kind: "cut", reporter: "c", source: "user", at: t0 + 3 * MINUTE });
    expect(result.outcome).toBe("agrees");
  });

  it("restores the power with two reporters and closes the outage", async () => {
    const first = await submitReport(db, { quarter: "isotry", kind: "back", reporter: "a", source: "user", at: t0 + 30 * MINUTE });
    expect(first.outcome).toBe("pending");
    const second = await submitReport(db, { quarter: "isotry", kind: "back", reporter: "b", source: "user", at: t0 + 31 * MINUTE });
    expect(second.outcome).toBe("flipped");
    expect(second.state).toMatchObject({ status: "on", since: t0 + 30 * MINUTE });
    const rows = await db.query("select count(*)::int as n from outages where quarter = 'isotry' and ended_at is not null");
    expect(rows[0].n).toBe(1);
  });

  it("limits the reports of one reporter per hour", async () => {
    const quarters = ["anosy", "isoraka", "ivandry", "ankatso", "anosibe", "67ha", "alarobia", "besarety", "andohalo", "tsiadana", "nanisana"];
    const at = t0 + 5 * 60 * MINUTE;
    const outcomes = [];
    for (const quarter of quarters) {
      outcomes.push(
        await submitReport(db, { quarter, kind: "cut", reporter: "spammer", source: "user", at }).then(
          () => "ok",
          (error: RateLimitError) => error.reason,
        ),
      );
    }
    expect(outcomes.filter((outcome) => outcome === "ok")).toHaveLength(10);
    expect(outcomes.at(-1)).toBe("reporter");
  });

  it("serialises concurrent reports: two reporters at the same time open one outage", async () => {
    const at = t0 + 8 * 60 * MINUTE;
    const results = await Promise.all(
      ["x", "y", "z"].map((reporter) =>
        submitReport(db, { quarter: "mahamasina", kind: "cut", reporter, source: "user", at }),
      ),
    );
    expect(results.map((result) => result.outcome).sort()).toEqual(["agrees", "flipped", "pending"]);
    const rows = await db.query("select count(*)::int as n from outages where quarter = 'mahamasina'");
    expect(rows[0].n).toBe(1);
  });
});

describe("simulator", () => {
  it("plans the same thing for the same arguments", () => {
    const now = t0;
    const step = Math.floor(now / 30_000);
    const a = planSim(step - 2880, step, new Map(), now);
    const b = planSim(step - 2880, step, new Map(), now);
    expect(a).toEqual(b);
    expect(a.outages.length).toBeGreaterThan(20);
    expect(a.outages.length).toBeLessThan(200);
  });

  it("fills two weeks of history once and keeps one open outage per quarter", async () => {
    await db.exec("truncate reports, outages, events, meta restart identity");
    const now = t0 + 24 * 60 * MINUTE;
    resetSimThrottle();
    await advanceSim(db, now);
    const before = await db.query("select count(*)::int as n from outages");
    expect(before[0].n as number).toBeGreaterThan(400);

    resetSimThrottle();
    await advanceSim(db, now);
    const after = await db.query("select count(*)::int as n from outages");
    expect(after[0].n).toBe(before[0].n);

    const stats = await getCityStats(db, now);
    expect(stats.matrix).toHaveLength(7);
    expect(stats.ranking.length).toBeGreaterThan(30);
    const share = stats.matrix.flatMap((row) => row.hours).filter((value): value is number => value !== null);
    const mean = share.reduce((sum, value) => sum + value, 0) / share.length;
    expect(mean).toBeGreaterThan(0.03);
    expect(mean).toBeLessThan(0.25);

    const snapshot = await getSnapshot(db, now);
    expect(snapshot.quarters).toHaveLength(47);
    const detail = await getQuarterDetail(db, "isotry", now);
    expect(detail.days).toHaveLength(7);
    expect(detail.hourlyRisk).toHaveLength(24);
  });

  it("confirms a lone visitor report with the simulated neighbour", async () => {
    const now = t0 + 24 * 60 * MINUTE + 60_000;
    const target = (await readStates(db, now)).find((state) => state.status === "on")!;
    const first = await submitReport(db, { quarter: target.slug, kind: "cut", reporter: "visitor", source: "user", at: now });
    expect(first.outcome).toBe("pending");

    resetSimThrottle();
    await advanceSim(db, now + 3_000);
    expect((await stateOf(target.slug, now + 3_000)).status).toBe("on");

    resetSimThrottle();
    await advanceSim(db, now + 8_000);
    expect(await stateOf(target.slug, now + 8_000)).toMatchObject({ status: "off", since: now });
    const rows = await db.query("select count(*)::int as n from reports where reporter = $1", [NEIGHBOUR]);
    expect(rows[0].n).toBe(1);
  });
});
