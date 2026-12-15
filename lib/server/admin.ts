import "server-only";
import {
  EARLY_SHEEP_THRESHOLD,
  HISTOGRAM_BUCKETS,
  histogram,
  histogramRange,
  robustMedian,
  type GameDate,
  type Histogram,
} from "@/lib/game";
import type { QuestionStats, Store } from "./store";

/**
 * The admin view: a read-only look at a day's crowd. It never writes. It
 * doesn't touch guesses, scores or the stats cache, so looking can't change
 * the game.
 */
export interface AdminQuestion {
  id: string;
  position: number;
  prompt: string;
  unit: string;
  guessCount: number;
  lastGuessAt: string | null;
  /** Fresh from the guesses table, right now. */
  median: number | null;
  histogram: Histogram | null;
  /** What players are being served (refreshed every 30s once a question has EARLY_SHEEP_THRESHOLD (20) guesses). */
  cache: Pick<QuestionStats, "median" | "guess_count" | "updated_at" | "final"> | null;
  cacheStale: boolean;
  /** Only when the viewer has answered this question (or asked for spoilers). */
  actual: number | null;
  /** The admin's crowd estimate. Same spoiler rule as `actual`. */
  estimate: number | null;
  /** No estimate set: early players are scored against each other alone. */
  estimateMissing: boolean;
  myGuess: number | null;
  voided: boolean;
}

export interface AdminDay {
  date: GameDate;
  questions: AdminQuestion[];
  /** Players with at least one guess that day / with all of the day's questions answered. */
  players: number;
  finished: number;
  finishedTotals: number[];
}

export const adminDay = async (
  store: Store,
  date: GameDate,
  viewerId: string | null,
  spoilers: boolean,
): Promise<AdminDay> => {
  const questions = await store.questionsForDate(date);
  const mine = viewerId ? await store.playerGuesses(viewerId, questions.map((q) => q.id)) : [];
  const players = new Set<string>();

  const rows = await Promise.all(
    questions.map(async (q): Promise<AdminQuestion> => {
      const [guesses, cached] = await Promise.all([store.guessesForQuestion(q.id), store.questionStats(q.id)]);
      guesses.forEach((g) => players.add(g.player_id));
      const values = guesses.map((g) => g.value);
      const median = values.length ? robustMedian(values) : null;
      const myGuess = mine.find((g) => g.question_id === q.id)?.value ?? null;
      const cacheUsable = cached !== null && cached.histogram.length === HISTOGRAM_BUCKETS;
      return {
        id: q.id,
        position: q.position,
        prompt: q.prompt,
        unit: q.unit,
        guessCount: values.length,
        lastGuessAt: guesses.reduce<string | null>((a, g) => (a && a > g.created_at ? a : g.created_at), null),
        median,
        histogram: median === null ? null : { ...histogramRange(median), counts: histogram(values, median).counts },
        cache: cached && {
          median: cached.median,
          guess_count: cached.guess_count,
          updated_at: cached.updated_at,
          final: cached.final,
        },
        // Below the early-sheep threshold every reveal recomputes, so a lagging cache is expected and harmless.
        cacheStale: !cacheUsable || (cached.guess_count !== values.length && values.length >= EARLY_SHEEP_THRESHOLD),
        actual: spoilers || myGuess !== null ? q.actual_answer : null,
        estimate: spoilers || myGuess !== null ? q.crowd_estimate : null,
        estimateMissing: q.crowd_estimate === null,
        myGuess,
        voided: q.voided,
      };
    }),
  );

  const finishedTotals = (await store.dailyTotals(date, questions.length)).sort((a, b) => b - a);
  return { date, questions: rows, players: players.size, finished: finishedTotals.length, finishedTotals };
};
