/**
 * Consensus rule: one report alone never changes the status of a quarter.
 * The status changes when enough distinct reporters announce the same change
 * inside a short time window.
 *
 * This file is pure (no database, no clock) so it can be tested alone.
 */

import { MINUTE } from "./time";
import type { Pending, PowerStatus, ReportKind } from "./types";

/** Distinct reporters needed to change the status of a quarter. */
export const CONFIRMATIONS_NEEDED = 2;
/** A report counts for this long. */
export const REPORT_WINDOW = 20 * MINUTE;

export interface ReportLike {
  kind: ReportKind;
  reporter: string;
  at: number;
}

/** The report kind that would change the given status. */
export function oppositeKind(status: PowerStatus): ReportKind {
  return status === "on" ? "cut" : "back";
}

export interface PendingResult {
  pending: Pending | null;
  /** Time of the earliest counted report: the best estimate of the real change. */
  earliest: number | null;
  /** True when enough distinct reporters agree. */
  reached: boolean;
}

/**
 * Count the reports that announce a change of the current status.
 * Only reports newer than the last change and inside the window count,
 * and each reporter counts once.
 */
export function evaluatePending(
  status: PowerStatus,
  since: number | null,
  reports: readonly ReportLike[],
  now: number,
): PendingResult {
  const wanted = oppositeKind(status);
  const floor = Math.max(now - REPORT_WINDOW, since ?? -Infinity);
  const firstByReporter = new Map<string, number>();

  for (const report of reports) {
    if (report.kind !== wanted) continue;
    if (report.at <= floor || report.at > now) continue;
    const known = firstByReporter.get(report.reporter);
    if (known === undefined || report.at < known) firstByReporter.set(report.reporter, report.at);
  }

  if (firstByReporter.size === 0) return { pending: null, earliest: null, reached: false };

  const earliest = Math.min(...firstByReporter.values());
  return {
    pending: {
      kind: wanted,
      count: firstByReporter.size,
      needed: CONFIRMATIONS_NEEDED,
      until: earliest + REPORT_WINDOW,
    },
    earliest,
    reached: firstByReporter.size >= CONFIRMATIONS_NEEDED,
  };
}
