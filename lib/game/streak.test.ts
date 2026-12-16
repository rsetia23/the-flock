import { describe, expect, it } from "vitest";
import { dayTierOf, summarizeHistory } from "./history";
import { longestStreak, streakOf } from "./streak";
import { overallTierOf } from "./tiers";

describe("streakOf with frozen days", () => {
  it("bridges a frozen day without counting it", () => {
    expect(streakOf(["2026-12-10", "2026-12-12"], "2026-12-12", ["2026-12-11"])).toBe(2);
  });

  it("stays alive when yesterday was frozen and today isn't done", () => {
    expect(streakOf(["2026-12-09", "2026-12-10"], "2026-12-12", ["2026-12-11"])).toBe(2);
  });

  it("bridges several frozen days in a row", () => {
    expect(streakOf(["2026-12-08", "2026-12-12"], "2026-12-12", ["2026-12-09", "2026-12-10", "2026-12-11"])).toBe(2);
  });

  it("is 0 when only frozen days remain", () => {
    expect(streakOf([], "2026-12-12", ["2026-12-11"])).toBe(0);
  });

  it("counts a day that was both played and frozen once", () => {
    expect(streakOf(["2026-12-11", "2026-12-12"], "2026-12-12", ["2026-12-11"])).toBe(2);
  });

  it("still breaks on a gap that isn't frozen", () => {
    expect(streakOf(["2026-12-08", "2026-12-12"], "2026-12-12", ["2026-12-10"])).toBe(1);
  });
});

describe("longestStreak", () => {
  it("is 0 with no history", () => {
    expect(longestStreak([])).toBe(0);
  });

  it("finds the longest run, not the latest", () => {
    const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-06"];
    expect(longestStreak(days)).toBe(3);
  });

  it("joins runs across a frozen day", () => {
    const days = ["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-05"];
    expect(longestStreak(days)).toBe(2);
    expect(longestStreak(days, ["2026-12-03"])).toBe(4);
  });

  it("ignores input order and duplicates", () => {
    expect(longestStreak(["2026-12-03", "2026-12-01", "2026-12-02", "2026-12-02"])).toBe(3);
  });

  it("works across a month and year boundary", () => {
    expect(longestStreak(["2026-12-30", "2026-12-31", "2027-01-01"])).toBe(3);
  });
});

describe("summarizeHistory", () => {
  it("is empty before any full day", () => {
    expect(summarizeHistory([])).toEqual({ played: 0, average: null, best: null });
    expect(summarizeHistory([{ date: "2026-12-12", total: 300, complete: false }])).toEqual({
      played: 0,
      average: null,
      best: null,
    });
  });

  it("averages and ranks completed days only", () => {
    const summary = summarizeHistory([
      { date: "2026-12-14", total: 301, complete: true },
      { date: "2026-12-13", total: 499, complete: false },
      { date: "2026-12-12", total: 400, complete: true },
    ]);
    expect(summary).toEqual({ played: 2, average: 351, best: { date: "2026-12-12", total: 400 } });
  });

  it("keeps the earliest of tied best days", () => {
    const summary = summarizeHistory([
      { date: "2026-12-14", total: 400, complete: true },
      { date: "2026-12-12", total: 400, complete: true },
    ]);
    expect(summary.best).toEqual({ date: "2026-12-12", total: 400 });
  });
});

describe("dayTierOf", () => {
  it("matches overallTierOf on the day's scores", () => {
    const days = [
      [100, 100, 100, 100, 100],
      [100, 100, 100, 100, 99],
      [90, 85, 80, 85, 90],
      [60, 60, 59, 61, 60],
      [0, 0, 0, 0, 10],
      [100, 90, 80, 70],
    ];
    for (const scores of days) {
      const total = scores.reduce((a, b) => a + b, 0);
      expect(dayTierOf(total, scores.length).id).toBe(overallTierOf(scores).id);
    }
  });

  it("is the lowest tier when every question was voided", () => {
    expect(dayTierOf(0, 0).id).toBe("lost");
  });
});
