import { describe, expect, it } from "vitest";
import { robustMedian, scoreGuess } from "./scoring";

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
