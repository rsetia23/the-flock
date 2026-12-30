import { describe, expect, it } from "vitest";
import { EARLY_SHEEP_THRESHOLD } from "./config";
import { combineDay, countedLate, wouldHavePlaced } from "./late";
import { countsOf } from "./percentile";

const g = (question_id: string, score: number) => ({ question_id, score });

describe("countedLate", () => {
  it("drops a late guess on a question also answered on time", () => {
    const late = [g("q1", 90), g("q2", 40)];
    expect(countedLate(new Set(["q1"]), late)).toEqual([g("q2", 40)]);
  });
});

describe("combineDay", () => {
  it("adds late scores to the on-time result", () => {
    expect(combineDay({ total: 140, answered: 2 }, [g("q3", 50)], new Set())).toEqual({ total: 190, answered: 3, late: 1 });
  });

  it("counts a fully late day", () => {
    const late = ["q1", "q2", "q3", "q4", "q5"].map((id) => g(id, 70));
    expect(combineDay(null, late, new Set())).toEqual({ total: 350, answered: 5, late: 5 });
  });

  it("is the on-time result alone with nothing played late", () => {
    expect(combineDay({ total: 300, answered: 5 }, [], new Set())).toEqual({ total: 300, answered: 5, late: 0 });
  });

  it("leaves voided questions out of the total but counts them answered", () => {
    expect(combineDay({ total: 80, answered: 1 }, [g("q2", 90)], new Set(["q2"]))).toEqual({ total: 80, answered: 2, late: 1 });
  });
});

describe("wouldHavePlaced", () => {
  const max = 500;
  const finished = Array.from({ length: 40 }, (_, i) => i * 10); // 0, 10, ... 390

  it("places a late total among the day's on-time finishers", () => {
    // 30 of 40 finishers scored below 300.
    expect(wouldHavePlaced(300, countsOf(finished, max), finished.length)).toBe(25);
  });

  it("is never top 0%", () => {
    expect(wouldHavePlaced(500, countsOf(finished, max), finished.length)).toBe(1);
  });

  it("is null while too few sheep finished that day", () => {
    const few = finished.slice(0, EARLY_SHEEP_THRESHOLD - 1);
    expect(wouldHavePlaced(300, countsOf(few, max), few.length)).toBeNull();
  });
});
