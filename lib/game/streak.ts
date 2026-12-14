import { addDays, type GameDate } from "./gameDay";

/**
 * Consecutive completed game days ending today (or yesterday, if today isn't
 * finished yet so the streak is still alive).
 */
export const streakOf = (completedDates: readonly GameDate[], today: GameDate): number => {
  const done = new Set(completedDates);
  let day = done.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (done.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
};
