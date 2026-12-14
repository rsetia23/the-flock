import { HISTOGRAM_BUCKETS, HISTOGRAM_DECADES, MAX_GRAPH_COLUMNS } from "./config";

export interface Histogram {
  /** Left edge (median / 1000). */
  lo: number;
  /** Right edge (median × 1000). */
  hi: number;
  /** Guess counts per log-scale bucket. Values outside [lo, hi] land in the end buckets. */
  counts: number[];
}

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** Where a value sits on the log axis from lo to hi, 0 to 1 (clamped). */
export const logPosition = (value: number, lo: number, hi: number): number =>
  clamp(Math.log(value / lo) / Math.log(hi / lo), 0, 1);

/** The span the stored histogram covers: 3 decades either side of the median. */
export const histogramRange = (median: number): { lo: number; hi: number } => {
  const f = 10 ** HISTOGRAM_DECADES;
  return { lo: median / f, hi: median * f };
};

export const histogram = (
  values: readonly number[],
  median: number,
  buckets: number = HISTOGRAM_BUCKETS,
): Histogram => {
  const { lo, hi } = histogramRange(median);
  const counts = new Array<number>(buckets).fill(0);
  for (const v of values) {
    const idx = clamp(Math.floor(logPosition(v, lo, hi) * buckets), 0, buckets - 1);
    counts[idx] += 1;
  }
  return { lo, hi, counts };
};

/** What the reveal graph draws: a window of the histogram, merged into columns. */
export interface GraphView {
  lo: number;
  hi: number;
  /** Guess counts per drawn column, left to right. */
  columns: number[];
}

/**
 * Pick the graph window for one reveal. Starts at one decade either side of
 * the median, then widens to fit every point (your guess, the real answer)
 * and the middle 90% of the crowd, so nothing important is pinned to an edge
 * but a lone troll can't squash the view. Fine buckets are merged so there are
 * at most `maxColumns` columns.
 */
export const viewWindow = (
  h: Histogram,
  points: readonly number[],
  maxColumns: number = MAX_GRAPH_COLUMNS,
): GraphView => {
  const n = h.counts.length;
  const perDecade = n / Math.log10(h.hi / h.lo);
  const indexOf = (v: number) => clamp(Math.floor(logPosition(v, h.lo, h.hi) * n), 0, n - 1);

  let start = Math.round(n / 2 - perDecade);
  let end = Math.round(n / 2 + perDecade); // exclusive
  for (const p of points) {
    const i = indexOf(p);
    start = Math.min(start, i - 1);
    end = Math.max(end, i + 2);
  }

  const total = h.counts.reduce((a, b) => a + b, 0);
  if (total > 0) {
    let seen = 0;
    let low = -1;
    let high = -1;
    h.counts.forEach((c, i) => {
      seen += c;
      if (low < 0 && seen > total * 0.05) low = i;
      if (high < 0 && seen >= total * 0.95) high = i;
    });
    start = Math.min(start, low);
    end = Math.max(end, high + 1);
  }
  start = Math.max(0, start);
  end = Math.min(n, end);

  // Make the width a whole number of columns, growing right first, then left.
  const k = Math.ceil((end - start) / maxColumns);
  const short = (k - ((end - start) % k)) % k;
  const grow = Math.min(short, n - end);
  end += grow;
  start = Math.max(0, start - (short - grow));

  const columns: number[] = [];
  for (let s = start; s < end; s += k) {
    columns.push(h.counts.slice(s, Math.min(s + k, end)).reduce((a, b) => a + b, 0));
  }
  const step = Math.log(h.hi / h.lo) / n;
  return { lo: h.lo * Math.exp(step * start), hi: h.lo * Math.exp(step * end), columns };
};

/** Round axis ticks (1, 10, 100, 1K, …) inside [lo, hi]; every other decade if crowded. */
export const axisTicks = (lo: number, hi: number, maxTicks = 5): number[] => {
  const ticks: number[] = [];
  for (let e = Math.ceil(Math.log10(lo) - 1e-9); 10 ** e <= hi * (1 + 1e-9); e++) {
    if (10 ** e >= 1) ticks.push(10 ** e); // guesses are whole numbers ≥ 1
  }
  return ticks.length > maxTicks ? ticks.filter((_, i) => i % 2 === 0) : ticks;
};
