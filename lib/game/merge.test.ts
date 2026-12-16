import { describe, expect, it } from "vitest";
import { planMerge, type MergeDay } from "./merge";

const day = (date: string, total: number, answered = 5, locked = true): MergeDay => ({ date, total, answered, locked });

describe("planMerge", () => {
  it("moves days only the device played", () => {
    const plan = planMerge([day("2026-12-12", 300)], [day("2026-12-13", 250), day("2026-12-14", 200, 5, false)]);
    expect(plan).toEqual({ move: ["2026-12-13", "2026-12-14"], swap: [] });
  });

  it("swaps in the device's day when its locked total is higher", () => {
    expect(planMerge([day("2026-12-12", 300)], [day("2026-12-12", 301)])).toEqual({ move: [], swap: ["2026-12-12"] });
  });

  it("keeps the account's day on a tie or a lower device total", () => {
    expect(planMerge([day("2026-12-12", 300)], [day("2026-12-12", 300)])).toEqual({ move: [], swap: [] });
    expect(planMerge([day("2026-12-12", 300)], [day("2026-12-12", 120)])).toEqual({ move: [], swap: [] });
  });

  it("prefers a full day over a partly played one, whatever the totals", () => {
    // The account only answered two questions; the device played all five, for less.
    expect(planMerge([day("2026-12-12", 180, 2)], [day("2026-12-12", 150)]).swap).toEqual(["2026-12-12"]);
    expect(planMerge([day("2026-12-12", 150)], [day("2026-12-12", 180, 2)]).swap).toEqual([]);
  });

  it("never swaps a day that isn't locked yet", () => {
    expect(planMerge([day("2026-12-14", 100, 5, false)], [day("2026-12-14", 400, 5, false)]).swap).toEqual([]);
    expect(planMerge([day("2026-12-14", 100, 5, false)], [day("2026-12-14", 400)]).swap).toEqual([]);
  });

  it("does nothing for an empty device", () => {
    expect(planMerge([day("2026-12-12", 300)], [])).toEqual({ move: [], swap: [] });
  });

  it("lists dates in order", () => {
    const plan = planMerge([], [day("2026-12-14", 1), day("2026-12-12", 1), day("2026-12-13", 1)]);
    expect(plan.move).toEqual(["2026-12-12", "2026-12-13", "2026-12-14"]);
  });
});
