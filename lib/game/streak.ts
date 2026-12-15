import { addDays, daysBetween, type GameDate } from "./gameDay";

/**
 * Consecutive completed game days ending today (or yesterday, if today isn't
 * finished yet so the streak is still alive).
 *
 * A frozen day (a streak freeze covered it) keeps the streak alive but doesn't
 * add to it: 12 days, a frozen day, then today makes 13.
 */
export const streakOf = (
  completedDates: readonly GameDate[],
  today: GameDate,
  frozenDates: readonly GameDate[] = [],
): number => {
  const done = new Set(completedDates);
  const frozen = new Set(frozenDates);
  const covered = (d: GameDate) => done.has(d) || frozen.has(d);
  let day = covered(today) ? today : addDays(today, -1);
  let streak = 0;
  while (covered(day)) {
    if (done.has(day)) streak += 1;
    day = addDays(day, -1);
  }
  return streak;
};

/** The longest streak ever, counted the same way as streakOf. */
export const longestStreak = (
  completedDates: readonly GameDate[],
  frozenDates: readonly GameDate[] = [],
): number => {
  const done = new Set(completedDates);
  const days = [...new Set([...completedDates, ...frozenDates])].sort();
  let best = 0;
  let run = 0;
  days.forEach((day, i) => {
    if (i > 0 && daysBetween(days[i - 1], day) !== 1) run = 0;
    if (done.has(day)) run += 1;
    best = Math.max(best, run);
  });
  return best;
};
