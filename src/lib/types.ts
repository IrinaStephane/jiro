/** Types shared by the server and the browser. All times are epoch milliseconds. */

export type ReportKind = "cut" | "back";
export type PowerStatus = "on" | "off";
export type Source = "user" | "sim";

export interface Pending {
  /** The change that reporters announce (opposite of the current status). */
  kind: ReportKind;
  /** Distinct reporters so far. */
  count: number;
  /** Distinct reporters needed to change the status. */
  needed: number;
  /** After this time the pending reports are too old to count. */
  until: number;
}

export interface QuarterState {
  slug: string;
  status: PowerStatus;
  /** Start of the current status, or null when no change was ever recorded. */
  since: number | null;
  pending: Pending | null;
}

export interface FeedEvent {
  id: number;
  /** "report": one person reported. "flip": the status of the quarter changed. */
  type: "report" | "flip";
  quarter: string;
  kind: ReportKind;
  source: Source;
  at: number;
}

export interface Snapshot {
  now: number;
  demo: boolean;
  quarters: QuarterState[];
  events: FeedEvent[];
}

export interface StreamMessage {
  event: FeedEvent;
  state: QuarterState;
}

export interface Interval {
  quarter: string;
  start: number;
  /** null when the outage is still open. */
  end: number | null;
}

export interface RankingRow {
  slug: string;
  offMs: number;
  cuts: number;
}

export interface HourMatrixRow {
  /** Start of the local day. */
  dayStart: number;
  /** 24 values in [0, 1]: share of quarter-time without power. null = hour in the future. */
  hours: (number | null)[];
}

export interface CityStats {
  windowDays: number;
  matrix: HourMatrixRow[];
  ranking: RankingRow[];
  totalCuts: number;
  meanCutMs: number | null;
}

export interface QuarterDetail {
  state: QuarterState;
  windowDays: number;
  offMs: number;
  cuts: number;
  meanCutMs: number | null;
  longestCutMs: number | null;
  /** 24 values in [0, 1]: share of the time without power at this local hour. */
  hourlyRisk: number[];
  /** One entry per local day, oldest first, with the outage segments of that day. */
  days: { dayStart: number; segments: { start: number; end: number }[] }[];
  events: FeedEvent[];
}

export type ReportOutcome = "agrees" | "pending" | "flipped";

export interface ReportResponse {
  outcome: ReportOutcome;
  state: QuarterState;
}
