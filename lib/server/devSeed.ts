import "server-only";
import { LAUNCH_DATE, addDays, gameDateOf, startOfGameDate, type GameDate } from "@/lib/game";
import { finalizeDay, getToday, submitGuess } from "./game";
import type { Store } from "./store";

/** Normal(0,1) via Box-Muller. */
const gaussian = (rand: () => number) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

/**
 * Local development only: play `days` past days as this player, through the
 * real guess and end-of-day code, so the history page has weeks to show.
 * The last week is always played in full (a live streak); before that, some
 * days are skipped or left half done. Never before launch day: there was no
 * Day 0. A player who already has past days is
 * left alone, so running it twice changes nothing.
 */
export const seedHistory = async (
  store: Store,
  playerId: string,
  now: Date,
  days: number,
  rand: () => number = Math.random,
): Promise<GameDate[]> => {
  const today = gameDateOf(now);
  const existing = await store.playerDailyResults(playerId);
  if (existing.some((r) => r.game_date < today)) return [];
  const seeded: GameDate[] = [];
  for (let back = days; back >= 1; back--) {
    const date = addDays(today, -back);
    if (date < LAUNCH_DATE) continue;
    const roll = rand();
    if (back > 7 && roll < 0.12) continue; // skipped
    const answerCount = back > 7 && roll < 0.2 ? 2 : Infinity; // half done
    const noon = new Date(startOfGameDate(date).getTime() + 12 * 3_600_000);
    const { questions } = await getToday(store, playerId, noon, "http://localhost");
    for (const q of questions.slice(0, answerCount)) {
      const row = await store.question(q.id);
      if (!row) continue;
      // Near the real answer, give or take: some days land close to the flock, some don't.
      const value = Math.round(row.actual_answer * Math.exp(gaussian(rand) * 0.6));
      await submitGuess(store, playerId, q.id, Math.min(row.max_valid, Math.max(row.min_valid, value)), noon);
    }
    await finalizeDay(store, date, new Date(startOfGameDate(addDays(date, 1)).getTime() + 6 * 60_000));
    seeded.push(date);
  }
  return seeded;
};
