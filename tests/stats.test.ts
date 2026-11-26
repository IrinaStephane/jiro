import { describe, expect, it } from "vitest";
import { cutDurations, daySegments, hourMatrix, hourlyRisk, overlap, ranking, riskiestWindow } from "@/lib/stats";
import { DAY, HOUR, formatDuration, localDayStart, localHour } from "@/lib/time";

// 2026-11-23 12:00 in Antananarivo = 09:00 UTC.
const noon = Date.UTC(2026, 10, 23, 9, 0, 0);
const today = localDayStart(noon);

describe("time", () => {
  it("uses the Antananarivo day (UTC+3)", () => {
    expect(today).toBe(Date.UTC(2026, 10, 22, 21, 0, 0));
    expect(localHour(noon)).toBe(12);
    expect(localHour(today)).toBe(0);
  });

  it("formats durations", () => {
    expect(formatDuration(45 * 60_000)).toBe("45 min");
    expect(formatDuration(125 * 60_000)).toBe("2 h 05");
    expect(formatDuration(DAY + 4 * HOUR)).toBe("1 j 4 h");
  });
});

describe("stats", () => {
  it("measures the overlap of two ranges", () => {
    expect(overlap(0, 10, 5, 20)).toBe(5);
    expect(overlap(0, 10, 10, 20)).toBe(0);
  });

  it("builds the hour matrix as a share of quarter-time", () => {
    // One of two quarters is cut from 08:00 to 08:30 today.
    const intervals = [{ quarter: "a", start: today + 8 * HOUR, end: today + 8.5 * HOUR }];
    const matrix = hourMatrix(intervals, 2, noon, 2);
    expect(matrix).toHaveLength(2);
    expect(matrix[1].hours[8]).toBeCloseTo(0.25);
    expect(matrix[1].hours[9]).toBe(0);
    expect(matrix[1].hours[12]).toBeNull();
    expect(matrix[0].hours.every((value) => value === 0)).toBe(true);
  });

  it("counts an open outage up to now", () => {
    const intervals = [{ quarter: "a", start: noon - HOUR, end: null }];
    expect(ranking(intervals, today, noon)).toEqual([{ slug: "a", offMs: HOUR, cuts: 1 }]);
    expect(cutDurations(intervals)).toEqual({ mean: null, longest: null });
  });

  it("clips outages to the window and sorts the ranking", () => {
    const intervals = [
      { quarter: "a", start: today - HOUR, end: today + HOUR },
      { quarter: "b", start: today + 2 * HOUR, end: today + 5 * HOUR },
    ];
    const rows = ranking(intervals, today, noon);
    expect(rows.map((row) => row.slug)).toEqual(["b", "a"]);
    expect(rows[1]).toEqual({ slug: "a", offMs: HOUR, cuts: 0 });
  });

  it("computes the hourly risk and the riskiest window", () => {
    const intervals = [
      { quarter: "a", start: today - DAY + 18 * HOUR, end: today - DAY + 20 * HOUR },
      { quarter: "a", start: today - 2 * DAY + 18 * HOUR, end: today - 2 * DAY + 19 * HOUR },
    ];
    const risk = hourlyRisk(intervals, noon, 3);
    expect(risk[18]).toBeCloseTo(1); // 18:00 has only happened on the two past days
    expect(risk[19]).toBeCloseTo(0.5);
    expect(risk[3]).toBe(0);
    expect(riskiestWindow(risk, 2).hour).toBe(18);
  });

  it("splits an outage that crosses midnight", () => {
    const intervals = [{ quarter: "a", start: today - HOUR, end: today + HOUR }];
    const days = daySegments(intervals, noon, 2);
    expect(days[0].segments).toEqual([{ start: today - HOUR, end: today }]);
    expect(days[1].segments).toEqual([{ start: today, end: today + HOUR }]);
  });
});
