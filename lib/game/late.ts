import { EARLY_SHEEP_THRESHOLD } from "./config";
import { percentBelow, topPercent } from "./percentile";

/**
 * Playing past days late (#20). A late guess is scored against the day's
 * final median and kept apart from on-time play: it never changes the day's
 * crowd, scores, ranks or anyone's streak.
 */

export interface DayGuessScore {
  question_id: string;
  score: number;
}

/**
 * Late guesses that still count: one on a question also answered on time is
 * dropped, and the on-time guess wins. That only happens when signing in folds
 * a device's on-time day into an account that had played it late.
 */
export const countedLate = <T extends DayGuessScore>(
  onTimeQuestionIds: ReadonlySet<string>,
  late: readonly T[],
): T[] => late.filter((g) => !onTimeQuestionIds.has(g.question_id));

export interface CombinedDay {
  /** On-time and late scores together, voided questions left out. */
  total: number;
  /** Questions answered on time or late, voided ones included. */
  answered: number;
  /** How many of those were answered late. */
  late: number;
}

/**
 * One player's day with its late guesses added. Pass only late guesses that
 * still count (see countedLate); `onTime` is the day's on-time result, if any.
 */
export const combineDay = (
  onTime: { total: number; answered: number } | null,
  late: readonly DayGuessScore[],
  voidedQuestionIds: ReadonlySet<string>,
): CombinedDay => {
  const lateTotal = late.filter((g) => !voidedQuestionIds.has(g.question_id)).reduce((sum, g) => sum + g.score, 0);
  return {
    total: (onTime?.total ?? 0) + lateTotal,
    answered: (onTime?.answered ?? 0) + late.length,
    late: late.length,
  };
};

/**
 * "You'd have been in the top X%": where a total played partly or fully late
 * would have placed among the sheep who finished that day on time. Null if
 * too few finished for a rank, the same rule as the on-time rank.
 */
export const wouldHavePlaced = (total: number, totalCounts: readonly number[], finishedPlayers: number): number | null =>
  finishedPlayers >= EARLY_SHEEP_THRESHOLD ? topPercent(percentBelow(total, totalCounts)) : null;
