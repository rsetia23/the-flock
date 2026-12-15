import { PRIOR_FADE_STEP, PRIOR_GUESSES, TROLL_FILTER_MIN_GUESSES } from "./config";

/**
 * Score a guess against the crowd median, 0 to 100, on a log scale so that
 * every question's scale is fair. Exact match = 100, off by 4x or more = 0.
 */
export const scoreGuess = (guess: number, median: number): number => {
  const err = Math.abs(Math.log(guess / median));
  return Math.round(100 * Math.max(0, 1 - err / Math.log(4)));
};

/**
 * Median of the log of the guesses, after dropping IQR outliers (anti-troll)
 * once the crowd is big enough for that to mean anything. With an even count
 * it's the midpoint (on the log scale) of the two middle guesses.
 */
export const robustMedian = (guesses: readonly number[]): number => {
  if (guesses.length === 0) throw new Error("robustMedian needs at least one guess");
  const logs = guesses.map(Math.log).sort((a, b) => a - b);
  let kept = logs;
  if (logs.length >= TROLL_FILTER_MIN_GUESSES) {
    const q = (p: number) => logs[Math.floor(p * (logs.length - 1))];
    const [q1, q3] = [q(0.25), q(0.75)];
    const iqr = q3 - q1;
    kept = logs.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr);
  }
  const mid = Math.floor(kept.length / 2);
  return Math.exp(kept.length % 2 === 1 ? kept[mid] : (kept[mid - 1] + kept[mid]) / 2);
};

/** How many pretend guesses the starting estimate is worth alongside this many real ones. */
export const priorWeight = (realCount: number): number =>
  Math.max(0, PRIOR_GUESSES - Math.floor(realCount / PRIOR_FADE_STEP));

/**
 * The crowd's answer: the robust median of the real guesses plus a few pretend
 * guesses at `prior` (the admin's estimate of the crowd), which fade out as the
 * flock grows. With no estimate it's just the real guesses.
 */
export const crowdMedian = (guesses: readonly number[], prior: number | null): number =>
  robustMedian(prior === null ? guesses : [...guesses, ...Array<number>(priorWeight(guesses.length)).fill(prior)]);
