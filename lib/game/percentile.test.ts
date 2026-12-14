import { describe, expect, it } from "vitest";
import { countsOf, percentBelow, topPercent } from "./percentile";

describe("percentile", () => {
  const counts = countsOf([0, 10, 20, 50, 50, 80, 90, 100, 100, 100], 100);

  it("counts scores", () => {
    expect(counts).toHaveLength(101);
    expect(counts[100]).toBe(3);
    expect(counts[50]).toBe(2);
  });

  it("is the share strictly below", () => {
    expect(percentBelow(50, counts)).toBe(30);
    expect(percentBelow(100, counts)).toBe(70);
    expect(percentBelow(0, counts)).toBe(0);
    expect(percentBelow(101, counts)).toBe(100);
  });

  it("is 0 with no entries", () => {
    expect(percentBelow(50, countsOf([], 100))).toBe(0);
  });

  it("works for daily totals out of 500", () => {
    const totals = countsOf([100, 200, 300, 400, 500], 500);
    expect(percentBelow(400, totals)).toBe(60);
  });

  it("turns share below into top X%", () => {
    expect(topPercent(70)).toBe(30);
    expect(topPercent(100)).toBe(1);
    expect(topPercent(0)).toBe(100);
  });
});
