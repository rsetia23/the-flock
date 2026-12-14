import { describe, expect, it } from "vitest";
import { countsOf } from "./percentile";
import { HILL_BUCKETS, hillHeightAt, scoreHill } from "./scoreHill";

const hillOf = (totals: number[], maxTotal = 500) => scoreHill(countsOf(totals, 500), maxTotal);

describe("scoreHill", () => {
  it("has one height per column, the tallest at 1", () => {
    const hill = hillOf([200, 210, 220, 230, 250, 300]);
    expect(hill).toHaveLength(HILL_BUCKETS);
    expect(Math.max(...hill)).toBe(1);
    expect(hill.every((h) => h >= 0 && h <= 1)).toBe(true);
  });

  it("peaks where most players scored", () => {
    const hill = hillOf([100, 400, 400, 405, 410, 415]);
    expect(hill.indexOf(1)).toBe(Math.floor((405 / 500) * HILL_BUCKETS));
  });

  it("drops to the ground where nobody scored", () => {
    const hill = hillOf([240, 250, 260]);
    expect(hill[0]).toBe(0);
    expect(hill[HILL_BUCKETS - 1]).toBe(0);
  });

  it("keeps a real second lump instead of blurring it into one bell", () => {
    const hill = hillOf([50, 55, 60, 60, 65, 440, 445, 450, 450, 455]);
    const middle = hill[Math.floor(HILL_BUCKETS / 2)];
    expect(hill[Math.floor((60 / 500) * HILL_BUCKETS)]).toBeGreaterThan(0.6);
    expect(hill[Math.floor((450 / 500) * HILL_BUCKETS)]).toBeGreaterThan(0.6);
    expect(middle).toBe(0);
  });

  it("is flat ground with no players", () => {
    expect(hillOf([])).toEqual(new Array(HILL_BUCKETS).fill(0));
  });

  it("fits a smaller day (voided question) and keeps a perfect score in the last column", () => {
    const hill = hillOf([400, 400, 380], 400);
    expect(hill[HILL_BUCKETS - 1]).toBe(1);
  });
});

describe("hillHeightAt", () => {
  it("reads the column under a score, blending between column centers", () => {
    const hill = [0, 1, 0, 0];
    expect(hillHeightAt(hill, 150, 400)).toBe(1); // center of column 1
    expect(hillHeightAt(hill, 200, 400)).toBeCloseTo(0.5); // halfway to column 2
    expect(hillHeightAt(hill, 0, 400)).toBe(0);
    expect(hillHeightAt(hill, 400, 400)).toBe(0);
  });
});
