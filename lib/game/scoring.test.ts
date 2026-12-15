import { describe, expect, it } from "vitest";
import { crowdMedian, priorWeight, robustMedian, scoreGuess } from "./scoring";

describe("scoreGuess", () => {
  it("is 100 for an exact match", () => {
    expect(scoreGuess(1000, 1000)).toBe(100);
  });

  it("is 0 at 4x off or more, either direction", () => {
    expect(scoreGuess(4000, 1000)).toBe(0);
    expect(scoreGuess(250, 1000)).toBe(0);
    expect(scoreGuess(100_000, 1000)).toBe(0);
    expect(scoreGuess(1, 1000)).toBe(0);
  });

  it("is symmetric in ratio", () => {
    expect(scoreGuess(2000, 1000)).toBe(scoreGuess(500, 1000));
    expect(scoreGuess(2000, 1000)).toBe(50);
  });

  it("is scale free", () => {
    expect(scoreGuess(12, 10)).toBe(scoreGuess(12_000, 10_000));
  });

  it("handles a median that came back through exp(log(x))", () => {
    expect(scoreGuess(3, Math.exp(Math.log(3)))).toBe(100);
  });
});

describe("robustMedian", () => {
  it("returns the single guess", () => {
    expect(robustMedian([42])).toBeCloseTo(42);
  });

  it("returns the middle value of an odd set", () => {
    expect(robustMedian([1, 10, 100, 1000, 10_000])).toBeCloseTo(100);
  });

  it("takes the log-scale midpoint of an even set", () => {
    expect(robustMedian([10, 20, 30, 40])).toBeCloseTo(Math.sqrt(20 * 30));
  });

  it("doesn't throw anyone out of a 2-sheep crowd", () => {
    // Was 100: the IQR filter collapsed and discarded the 10,000.
    expect(robustMedian([100, 10_000])).toBeCloseTo(1000);
  });

  it("only filters trolls once there are 8 guesses", () => {
    // 7 guesses: the 1e9 counts, so the plain middle (400) is the median.
    // (Filtered, it would be the midpoint of 300 and 400.)
    expect(robustMedian([100, 200, 300, 400, 500, 600, 1e9])).toBeCloseTo(400);
    // 8 guesses: the 1e9 is dropped, leaving 7 with 400 in the middle.
    // (Unfiltered, it would be the midpoint of 400 and 500.)
    expect(robustMedian([100, 200, 300, 400, 500, 600, 700, 1e9])).toBeCloseTo(400);
  });

  it("ignores order", () => {
    expect(robustMedian([300, 100, 200])).toBeCloseTo(200);
  });

  it("drops trolls far outside the IQR", () => {
    const honest = [900, 950, 1000, 1000, 1050, 1100, 1200];
    const trolls = [1e9, 1e9, 1e9];
    const plain = [...honest, ...trolls].sort((a, b) => a - b)[5];
    expect(plain).toBe(1100); // trolls drag the naive middle upward
    expect(robustMedian([...honest, ...trolls])).toBeCloseTo(1000); // honest median
  });

  it("throws on no guesses", () => {
    expect(() => robustMedian([])).toThrow();
  });
});

describe("priorWeight", () => {
  it("fades from 3 pretend guesses to none at 15 real ones", () => {
    expect([0, 1, 4, 5, 9, 10, 14, 15, 200].map(priorWeight)).toEqual([3, 3, 3, 2, 2, 1, 1, 0, 0]);
  });
});

describe("crowdMedian", () => {
  it("is the starting estimate when only one sheep has guessed", () => {
    expect(crowdMedian([500], 50)).toBeCloseTo(50);
  });

  it("so the first sheep doesn't get a free 100", () => {
    expect(scoreGuess(500, crowdMedian([500], 50))).toBe(0);
  });

  it("follows the real crowd once it outnumbers the estimate", () => {
    const crowd = [80, 90, 100, 110, 120, 95, 105];
    expect(crowdMedian(crowd, 10)).toBeCloseTo(robustMedian([...crowd, 10, 10]));
    expect(crowdMedian(crowd, 10)).toBeGreaterThan(80);
  });

  it("ignores the estimate entirely from 15 guesses", () => {
    const crowd = Array.from({ length: 15 }, (_, i) => 100 + i);
    expect(crowdMedian(crowd, 1)).toBeCloseTo(robustMedian(crowd));
  });

  it("is just the real guesses when there's no estimate", () => {
    expect(crowdMedian([500], null)).toBeCloseTo(500);
    expect(crowdMedian([10, 100, 1000], null)).toBeCloseTo(robustMedian([10, 100, 1000]));
  });

  it("can't be dragged far by one early troll", () => {
    expect(crowdMedian([999_999_999], 100)).toBeCloseTo(100);
  });
});
