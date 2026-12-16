import type { GameDate } from "./gameDay";
import { overallTierOf, tierOf, type Tier } from "./tiers";

export interface HistoryEntry {
  date: GameDate;
  total: number;
  /** Answered every question that day. */
  complete: boolean;
}

export interface HistorySummary {
  /** Days where every question was answered. */
  played: number;
  /** Mean total over those days, rounded. Null before the first one. */
  average: number | null;
  /** Highest total on a completed day; the earliest one wins a tie. */
  best: { date: GameDate; total: number } | null;
}

/** Totals across past days. Partly played days show in the list but don't count here. */
export const summarizeHistory = (days: readonly HistoryEntry[]): HistorySummary => {
  const complete = days.filter((d) => d.complete);
  if (complete.length === 0) return { played: 0, average: null, best: null };
  const sum = complete.reduce((s, d) => s + d.total, 0);
  const best = complete.reduce((b, d) => (d.total > b.total || (d.total === b.total && d.date < b.date) ? d : b));
  return {
    played: complete.length,
    average: Math.round(sum / complete.length),
    best: { date: best.date, total: best.total },
  };
};

/**
 * A day's overall tier from its total, matching overallTierOf on the day's
 * question scores: the average over questions that count (not voided).
 */
export const dayTierOf = (total: number, countedQuestions: number): Tier =>
  countedQuestions > 0 ? tierOf(Math.floor(total / countedQuestions)) : overallTierOf([]);
