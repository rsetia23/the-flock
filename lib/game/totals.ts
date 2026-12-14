export interface ScoredGuess {
  player_id: string;
  question_id: string;
  score: number;
}

export interface PlayerDay {
  player_id: string;
  /** Sum of scores on questions that count (not voided). */
  total: number;
  /** Questions answered, voided ones included. */
  answered: number;
}

/** Roll up each player's day from their scored guesses. */
export const playerDays = (
  guesses: readonly ScoredGuess[],
  voidedQuestionIds: ReadonlySet<string>,
): PlayerDay[] => {
  const byPlayer = new Map<string, PlayerDay>();
  for (const g of guesses) {
    const day = byPlayer.get(g.player_id) ?? { player_id: g.player_id, total: 0, answered: 0 };
    day.answered += 1;
    if (!voidedQuestionIds.has(g.question_id)) day.total += g.score;
    byPlayer.set(g.player_id, day);
  }
  return [...byPlayer.values()];
};
