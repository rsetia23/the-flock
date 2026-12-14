/** counts[s] = how many entries scored exactly s, for s in 0..max. */
export const countsOf = (scores: readonly number[], max: number): number[] => {
  const counts = new Array<number>(max + 1).fill(0);
  for (const s of scores) {
    const i = Math.min(max, Math.max(0, Math.round(s)));
    counts[i] += 1;
  }
  return counts;
};

/** Share (0 to 100, rounded) of entries that scored strictly below `score`. */
export const percentBelow = (score: number, counts: readonly number[]): number => {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  let below = 0;
  for (let s = 0; s < counts.length && s < score; s++) below += counts[s];
  return Math.round((100 * below) / total);
};

/** "Top X%" from the share below. Never shows "Top 0%". */
export const topPercent = (shareBelow: number): number => Math.max(1, 100 - shareBelow);
