import type { GameDate } from "@/lib/game";

export interface Question {
  id: string;
  game_date: GameDate;
  position: number;
  prompt: string;
  unit: string;
  actual_answer: number;
  /** The admin's guess at the crowd's median: early scores start from it. Never sent to players. */
  crowd_estimate: number | null;
  min_valid: number;
  max_valid: number;
  voided: boolean;
}

export interface Guess {
  id: string;
  question_id: string;
  player_id: string;
  value: number;
  provisional_score: number | null;
  final_score: number | null;
  created_at: string;
}

export interface DailyResult {
  player_id: string;
  game_date: GameDate;
  total: number;
  answered: number;
  locked: boolean;
}

export interface QuestionStats {
  question_id: string;
  median: number;
  guess_count: number;
  histogram: number[];
  score_counts: number[];
  final: boolean;
  updated_at: string;
}

export interface DayStats {
  game_date: GameDate;
  total_counts: number[];
  player_count: number;
  final: boolean;
  updated_at: string;
}

export interface NewGuess {
  question_id: string;
  player_id: string;
  value: number;
}

/** Everything the game needs from the database. */
export interface Store {
  questionsForDate(date: GameDate): Promise<Question[]>;
  question(id: string): Promise<Question | null>;
  /** Every question on any of these dates, sorted by date then position. */
  questionsForDates(dates: readonly GameDate[]): Promise<Question[]>;
  /** Distinct dates that have questions, in [from, to). */
  questionDates(from: GameDate, to: GameDate): Promise<GameDate[]>;

  /** Insert a guess. Returns "duplicate" if this player already answered. */
  insertGuess(guess: NewGuess): Promise<Guess | "duplicate">;
  setProvisionalScore(guessId: string, score: number): Promise<void>;
  guessValues(questionId: string): Promise<number[]>;
  guessCounts(questionIds: readonly string[]): Promise<Record<string, number>>;
  guessesForQuestion(questionId: string): Promise<Guess[]>;
  playerGuesses(playerId: string, questionIds: readonly string[]): Promise<Guess[]>;
  /** Write final_score on existing guesses (rows are complete guess rows). */
  saveFinalScores(guesses: readonly Guess[]): Promise<void>;

  questionStats(questionId: string): Promise<QuestionStats | null>;
  saveQuestionStats(stats: QuestionStats): Promise<void>;
  dayStats(date: GameDate): Promise<DayStats | null>;
  saveDayStats(stats: DayStats): Promise<void>;
  /** Stored day stats for any of these dates (missing dates are left out). */
  dayStatsFor(dates: readonly GameDate[]): Promise<DayStats[]>;
  /**
   * Claim the right to refresh stale stats: bumps updated_at to `now` only if
   * it is still `seenUpdatedAt`. Exactly one concurrent caller gets true.
   */
  claimQuestionStatsRefresh(questionId: string, seenUpdatedAt: string, now: Date): Promise<boolean>;
  claimDayStatsRefresh(date: GameDate, seenUpdatedAt: string, now: Date): Promise<boolean>;

  upsertDailyResults(rows: readonly DailyResult[]): Promise<void>;
  /** Totals of players who answered at least `minAnswered` questions that day. */
  dailyTotals(date: GameDate, minAnswered: number): Promise<number[]>;
  playerDailyResults(playerId: string): Promise<DailyResult[]>;
}
