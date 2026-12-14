/** Columns in the "where you landed" hill on the results screen. */
export const HILL_BUCKETS = 25;

// Light Gaussian smoothing (sigma = 1 column). Strong enough to turn a few dozen
// players into a hill, light enough that a real lump still shows as a bump.
const KERNEL = [0.054, 0.242, 0.399, 0.242, 0.054];

/**
 * Today's totals as a hill: `buckets` heights from 0 to 1 across 0..maxTotal,
 * tallest column = 1. `counts[s]` is how many players finished with total `s`
 * (DayStats.total_counts). Nothing is borrowed from outside the range, so the
 * hill drops to the ground where nobody scored.
 */
export const scoreHill = (counts: readonly number[], maxTotal: number, buckets = HILL_BUCKETS): number[] => {
  const bins = new Array<number>(buckets).fill(0);
  if (maxTotal <= 0 || buckets <= 0) return bins;
  for (let s = 0; s < counts.length; s++) {
    if (!counts[s]) continue;
    const share = Math.min(s, maxTotal) / maxTotal;
    bins[Math.min(buckets - 1, Math.floor(share * buckets))] += counts[s];
  }

  const half = (KERNEL.length - 1) / 2;
  const smooth = bins.map((_, i) =>
    KERNEL.reduce((sum, w, k) => {
      const j = i + k - half;
      return j >= 0 && j < buckets ? sum + w * bins[j] : sum;
    }, 0),
  );

  const peak = Math.max(...smooth);
  return peak > 0 ? smooth.map((v) => Math.round((v / peak) * 1000) / 1000) : bins;
};

/** Height of the hill at a total, read between column centers. */
export const hillHeightAt = (hill: readonly number[], total: number, maxTotal: number): number => {
  if (hill.length === 0 || maxTotal <= 0) return 0;
  const pos = (Math.min(Math.max(total, 0), maxTotal) / maxTotal) * hill.length - 0.5;
  const i = Math.floor(pos);
  if (i < 0) return hill[0];
  if (i >= hill.length - 1) return hill[hill.length - 1];
  const t = pos - i;
  return hill[i] * (1 - t) + hill[i + 1] * t;
};
