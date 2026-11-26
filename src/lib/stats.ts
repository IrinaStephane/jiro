/**
 * Statistics computed from outage intervals. Pure functions: no database, no clock.
 */

import { DAY, HOUR, localDayStart } from "./time";
import type { HourMatrixRow, Interval, RankingRow } from "./types";

/** Length of the part of [start, end) that lies inside [from, to). */
export function overlap(start: number, end: number, from: number, to: number): number {
  return Math.max(0, Math.min(end, to) - Math.max(start, from));
}

/** Local day starts of the last `days` days, oldest first, today included. */
export function lastDayStarts(now: number, days: number): number[] {
  const today = localDayStart(now);
  return Array.from({ length: days }, (_, index) => today - (days - 1 - index) * DAY);
}

/**
 * For each of the last `days` local days and each hour: the share of
 * quarter-time without power. Hours in the future are null. The current hour
 * is measured on its elapsed part only.
 */
export function hourMatrix(
  intervals: readonly Interval[],
  quarterCount: number,
  now: number,
  days: number,
): HourMatrixRow[] {
  return lastDayStarts(now, days).map((dayStart) => {
    const hours = Array.from({ length: 24 }, (_, hour) => {
      const from = dayStart + hour * HOUR;
      const to = Math.min(from + HOUR, now);
      if (to <= from) return null;
      let off = 0;
      for (const interval of intervals) off += overlap(interval.start, interval.end ?? now, from, to);
      return Math.min(1, off / ((to - from) * quarterCount));
    });
    return { dayStart, hours };
  });
}

/** Time without power and number of cuts per quarter inside [from, now). */
export function ranking(intervals: readonly Interval[], from: number, now: number): RankingRow[] {
  const rows = new Map<string, RankingRow>();
  for (const interval of intervals) {
    const offMs = overlap(interval.start, interval.end ?? now, from, now);
    if (offMs <= 0) continue;
    const row = rows.get(interval.quarter) ?? { slug: interval.quarter, offMs: 0, cuts: 0 };
    row.offMs += offMs;
    if (interval.start >= from) row.cuts += 1;
    rows.set(interval.quarter, row);
  }
  return [...rows.values()].sort((a, b) => b.offMs - a.offMs);
}

/** Mean and longest duration of the outages that are finished. */
export function cutDurations(intervals: readonly Interval[]): {
  mean: number | null;
  longest: number | null;
} {
  const durations = intervals
    .filter((interval) => interval.end !== null)
    .map((interval) => (interval.end as number) - interval.start);
  if (durations.length === 0) return { mean: null, longest: null };
  const total = durations.reduce((sum, value) => sum + value, 0);
  return { mean: total / durations.length, longest: Math.max(...durations) };
}

/**
 * For one quarter: share of the time without power at each local hour,
 * measured over the last `days` days.
 */
export function hourlyRisk(intervals: readonly Interval[], now: number, days: number): number[] {
  const off = new Array<number>(24).fill(0);
  const seen = new Array<number>(24).fill(0);
  for (const dayStart of lastDayStarts(now, days)) {
    for (let hour = 0; hour < 24; hour += 1) {
      const from = dayStart + hour * HOUR;
      const to = Math.min(from + HOUR, now);
      if (to <= from) continue;
      seen[hour] += to - from;
      for (const interval of intervals) {
        off[hour] += overlap(interval.start, interval.end ?? now, from, to);
      }
    }
  }
  return off.map((value, hour) => (seen[hour] > 0 ? Math.min(1, value / seen[hour]) : 0));
}

/** Outage segments clipped to each of the last `days` local days. */
export function daySegments(
  intervals: readonly Interval[],
  now: number,
  days: number,
): { dayStart: number; segments: { start: number; end: number }[] }[] {
  return lastDayStarts(now, days).map((dayStart) => {
    const dayEnd = Math.min(dayStart + DAY, now);
    const segments = intervals
      .map((interval) => ({
        start: Math.max(interval.start, dayStart),
        end: Math.min(interval.end ?? now, dayEnd),
      }))
      .filter((segment) => segment.end > segment.start)
      .sort((a, b) => a.start - b.start);
    return { dayStart, segments };
  });
}

/** The `width` consecutive hours with the highest total risk. Returns the first hour. */
export function riskiestWindow(risk: readonly number[], width: number): { hour: number; mean: number } {
  let best = { hour: 0, mean: -1 };
  for (let hour = 0; hour < 24; hour += 1) {
    let total = 0;
    for (let offset = 0; offset < width; offset += 1) total += risk[(hour + offset) % 24];
    const mean = total / width;
    if (mean > best.mean) best = { hour, mean };
  }
  return best;
}
