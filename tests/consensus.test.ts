import { describe, expect, it } from "vitest";
import { REPORT_WINDOW, evaluatePending } from "@/lib/consensus";
import { MINUTE } from "@/lib/time";

const now = 1_800_000_000_000;

describe("evaluatePending", () => {
  it("ignores reports that agree with the current status", () => {
    const result = evaluatePending("on", null, [{ kind: "back", reporter: "a", at: now - MINUTE }], now);
    expect(result.pending).toBeNull();
    expect(result.reached).toBe(false);
  });

  it("keeps one report pending", () => {
    const result = evaluatePending("on", null, [{ kind: "cut", reporter: "a", at: now - MINUTE }], now);
    expect(result.pending).toMatchObject({ kind: "cut", count: 1, needed: 2 });
    expect(result.reached).toBe(false);
  });

  it("counts a reporter once, however often they report", () => {
    const reports = [1, 2, 3].map((n) => ({ kind: "cut" as const, reporter: "a", at: now - n * MINUTE }));
    expect(evaluatePending("on", null, reports, now).reached).toBe(false);
  });

  it("is reached with two distinct reporters and dates the change at the first report", () => {
    const result = evaluatePending(
      "on",
      null,
      [
        { kind: "cut", reporter: "a", at: now - 5 * MINUTE },
        { kind: "cut", reporter: "b", at: now - MINUTE },
      ],
      now,
    );
    expect(result.reached).toBe(true);
    expect(result.earliest).toBe(now - 5 * MINUTE);
  });

  it("drops reports older than the window", () => {
    const result = evaluatePending(
      "on",
      null,
      [
        { kind: "cut", reporter: "a", at: now - REPORT_WINDOW - MINUTE },
        { kind: "cut", reporter: "b", at: now - MINUTE },
      ],
      now,
    );
    expect(result.pending?.count).toBe(1);
  });

  it("drops reports made before the last change of status", () => {
    const since = now - 3 * MINUTE;
    const result = evaluatePending(
      "off",
      since,
      [
        { kind: "back", reporter: "a", at: now - 10 * MINUTE },
        { kind: "back", reporter: "b", at: now - MINUTE },
      ],
      now,
    );
    expect(result.pending?.count).toBe(1);
  });
});
