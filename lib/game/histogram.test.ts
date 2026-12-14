import { describe, expect, it } from "vitest";
import { axisTicks, histogram, histogramRange, logPosition, viewWindow } from "./histogram";
import { HISTOGRAM_BUCKETS, MAX_GRAPH_COLUMNS } from "./config";

describe("histogram", () => {
  it("spans 3 decades either side of the median", () => {
    const h = histogram([], 1000);
    expect(h.lo).toBeCloseTo(1);
    expect(h.hi).toBeCloseTo(1_000_000);
    expect(h.counts).toHaveLength(HISTOGRAM_BUCKETS);
    expect(histogramRange(1000)).toEqual({ lo: h.lo, hi: h.hi });
  });

  it("puts the median in the middle", () => {
    const h = histogram([1000], 1000);
    expect(h.counts[HISTOGRAM_BUCKETS / 2]).toBe(1);
  });

  it("clamps out-of-range values into the end buckets", () => {
    const h = histogram([0.5, 1e9, 1e12], 1000);
    expect(h.counts[0]).toBe(1);
    expect(h.counts[HISTOGRAM_BUCKETS - 1]).toBe(2);
  });

  it("counts every value exactly once", () => {
    const values = [5, 50, 120, 400, 999, 1000, 1001, 3000, 9000, 50_000];
    const h = histogram(values, 1000);
    expect(h.counts.reduce((a, b) => a + b, 0)).toBe(values.length);
  });
});

describe("logPosition", () => {
  it("maps lo, middle and hi to 0, 0.5 and 1", () => {
    expect(logPosition(100, 100, 10_000)).toBeCloseTo(0);
    expect(logPosition(1000, 100, 10_000)).toBeCloseTo(0.5);
    expect(logPosition(10_000, 100, 10_000)).toBeCloseTo(1);
  });

  it("clamps", () => {
    expect(logPosition(1, 100, 10_000)).toBe(0);
    expect(logPosition(1e9, 100, 10_000)).toBe(1);
  });
});

describe("viewWindow", () => {
  const inside = (v: number, lo: number, hi: number) => v >= lo && v <= hi;

  it("is one decade either side of the median when everything is close", () => {
    const h = histogram([800, 1000, 1200], 1000);
    const view = viewWindow(h, [900, 1100, 1000]);
    expect(view.lo).toBeCloseTo(100);
    expect(view.hi).toBeCloseTo(10_000);
    expect(view.columns).toHaveLength(MAX_GRAPH_COLUMNS);
  });

  it("widens to show a guess and an answer far above the median (the bug report)", () => {
    // Flock median 100; you guessed 10,000; the real answer was 13,171.
    const h = histogram([100, 10_000], 100);
    const view = viewWindow(h, [10_000, 13_171, 100]);
    for (const v of [100, 10_000, 13_171]) expect(inside(v, view.lo, view.hi)).toBe(true);
    // ...with room to spare, so the markers aren't on the edge
    expect(logPosition(13_171, view.lo, view.hi)).toBeLessThan(0.97);
  });

  it("widens the other way for a guess far below", () => {
    const h = histogram([5000, 6000], 5000);
    const view = viewWindow(h, [10, 5000, 5500]);
    expect(inside(10, view.lo, view.hi)).toBe(true);
    expect(view.hi).toBeGreaterThanOrEqual(50_000 * 0.99);
  });

  it("doesn't let a lone troll stretch the view", () => {
    const values = [...Array.from({ length: 40 }, (_, i) => 900 + i * 5), 9e5];
    const h = histogram(values, 1000);
    const view = viewWindow(h, [1000, 1000, 1000]);
    expect(view.hi).toBeLessThan(20_000);
  });

  it("keeps every guess in the window's columns", () => {
    const values = [10, 100, 1000, 10_000, 100_000];
    const h = histogram(values, 1000);
    const view = viewWindow(h, [10, 100_000, 1000]);
    expect(view.columns.reduce((a, b) => a + b, 0)).toBe(values.length);
    expect(view.columns.length).toBeLessThanOrEqual(MAX_GRAPH_COLUMNS);
  });
});

describe("axisTicks", () => {
  it("gives the round decades in range", () => {
    expect(axisTicks(100, 10_000)).toEqual([100, 1000, 10_000]);
    expect(axisTicks(20, 2000)).toEqual([100, 1000]);
  });

  it("skips values below 1", () => {
    expect(axisTicks(0.3, 30)).toEqual([1, 10]);
  });

  it("thins out a wide range", () => {
    expect(axisTicks(1, 1e6)).toEqual([1, 100, 10_000, 1_000_000]);
  });
});
