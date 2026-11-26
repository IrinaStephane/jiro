/**
 * Read side: what the pages and the API show.
 */

import { QUARTERS } from "@/lib/quarters";
import { cutDurations, daySegments, hourMatrix, hourlyRisk, lastDayStarts, ranking } from "@/lib/stats";
import type {
  CityStats,
  FeedEvent,
  Interval,
  QuarterDetail,
  ReportKind,
  Snapshot,
  Source,
} from "@/lib/types";
import { config } from "./config";
import { getDb, toMs, toParam } from "./db";
import type { Db, Row } from "./db";
import { advanceSim } from "./sim";
import { readStates } from "./store";

export const CITY_WINDOW_DAYS = 7;
export const QUARTER_WINDOW_DAYS = 14;
const FEED_SIZE = 40;

/** The database, with the demo simulation brought up to date. */
export async function live(): Promise<{ db: Db; now: number }> {
  const db = await getDb();
  const now = Date.now();
  if (config.demo) await advanceSim(db, now);
  return { db, now };
}

function toEvent(row: Row): FeedEvent {
  return {
    id: row.id as number,
    type: row.type as FeedEvent["type"],
    quarter: row.quarter as string,
    kind: row.kind as ReportKind,
    source: row.source as Source,
    at: toMs(row.at),
  };
}

function toInterval(row: Row): Interval {
  return {
    quarter: row.quarter as string,
    start: toMs(row.started_at),
    end: row.ended_at === null ? null : toMs(row.ended_at),
  };
}

/** Events newer than `afterId`, oldest first. */
export async function eventsAfter(db: Db, afterId: number): Promise<FeedEvent[]> {
  const rows = await db.query(
    "select id, type, quarter, kind, source, at from events where id > $1 order by id limit 200",
    [afterId],
  );
  return rows.map(toEvent);
}

/** Id of the newest event, or 0. */
export async function lastEventId(db: Db): Promise<number> {
  const rows = await db.query("select coalesce(max(id), 0)::int as id from events");
  return rows[0].id as number;
}

export async function getSnapshot(db: Db, now: number): Promise<Snapshot> {
  const [quarters, events] = await Promise.all([
    readStates(db, now),
    db.query(
      "select id, type, quarter, kind, source, at from events order by id desc limit $1",
      [FEED_SIZE],
    ),
  ]);
  return { now, demo: config.demo, quarters, events: events.map(toEvent) };
}

/** Outages that overlap [from, now), for one quarter or for all. */
async function readIntervals(db: Db, from: number, quarter?: string): Promise<Interval[]> {
  const rows = await db.query(
    `select quarter, started_at, ended_at from outages
     where (ended_at is null or ended_at > $1::timestamptz)
       and ($2::text is null or quarter = $2)
     order by started_at`,
    [toParam(from), quarter ?? null],
  );
  return rows.map(toInterval);
}

export async function getCityStats(db: Db, now: number): Promise<CityStats> {
  const from = lastDayStarts(now, CITY_WINDOW_DAYS)[0];
  const intervals = await readIntervals(db, from);
  const started = intervals.filter((interval) => interval.start >= from);
  return {
    windowDays: CITY_WINDOW_DAYS,
    matrix: hourMatrix(intervals, QUARTERS.length, now, CITY_WINDOW_DAYS),
    ranking: ranking(intervals, from, now),
    totalCuts: started.length,
    meanCutMs: cutDurations(started).mean,
  };
}

export async function getQuarterDetail(db: Db, slug: string, now: number): Promise<QuarterDetail> {
  const from = lastDayStarts(now, QUARTER_WINDOW_DAYS)[0];
  const [states, intervals, events] = await Promise.all([
    readStates(db, now),
    readIntervals(db, from, slug),
    db.query(
      "select id, type, quarter, kind, source, at from events where quarter = $1 order by id desc limit 12",
      [slug],
    ),
  ]);
  const started = intervals.filter((interval) => interval.start >= from);
  const durations = cutDurations(started);
  const row = ranking(intervals, from, now)[0];
  return {
    state: states.find((state) => state.slug === slug)!,
    windowDays: QUARTER_WINDOW_DAYS,
    offMs: row?.offMs ?? 0,
    cuts: started.length,
    meanCutMs: durations.mean,
    longestCutMs: durations.longest,
    hourlyRisk: hourlyRisk(intervals, now, QUARTER_WINDOW_DAYS),
    days: daySegments(intervals, now, 7),
    events: events.map(toEvent),
  };
}
