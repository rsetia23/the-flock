import type { GameDate, MergePlan } from "@/lib/game";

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

/** A guess on a past day, played after it closed (#20). Never part of the day's crowd. */
export interface LateGuess {
  id: string;
  player_id: string;
  question_id: string;
  game_date: GameDate;
  value: number;
  /** Final: scored against the day's locked median. */
  score: number;
  created_at: string;
}

export type NewLateGuess = Pick<LateGuess, "player_id" | "question_id" | "game_date" | "value" | "score">;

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

/** An optional account: a Supabase Auth user linked to one player id. */
export interface Account {
  id: string;
  /** Supabase auth.users id. The email lives there and isn't copied. */
  auth_user_id: string;
  player_id: string;
  /** Shown only to friends (#12). Set before inviting or joining anyone. */
  display_name: string | null;
  /** This account's invite link is /friends/join/<invite_code>. Made on first use, replaced on reset. */
  invite_code: string | null;
  created_at: string;
}

/** A question a player suggested, for the admin to read. */
export interface Suggestion {
  id: string;
  player_id: string;
  text: string;
  created_at: string;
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

  /** Insert a late guess. Returns "duplicate" if this player already played that question late. */
  insertLateGuess(guess: NewLateGuess): Promise<LateGuess | "duplicate">;
  /** This player's late guesses on any of these questions. */
  playerLateGuesses(playerId: string, questionIds: readonly string[]): Promise<LateGuess[]>;
  /** Every late guess this player has made, for the history page. */
  allPlayerLateGuesses(playerId: string): Promise<LateGuess[]>;

  accountByAuthUser(authUserId: string): Promise<Account | null>;
  accountByPlayer(playerId: string): Promise<Account | null>;
  /** "taken" if that auth user or player already has an account (two sign-ins at once). */
  createAccount(account: { auth_user_id: string; player_id: string }): Promise<Account | "taken">;
  deleteAccount(id: string): Promise<void>;
  /**
   * Fold a device player's days into an account's player, all or nothing (see
   * planMerge). Throws, changing nothing, if the plan no longer fits the data.
   */
  mergePlayerDays(fromPlayer: string, toPlayer: string, plan: MergePlan): Promise<void>;

  accountsByIds(ids: readonly string[]): Promise<Account[]>;
  accountByInviteCode(code: string): Promise<Account | null>;
  setDisplayName(accountId: string, name: string): Promise<void>;
  /**
   * Set the invite code only if it is still `previous` (null: not made yet), so
   * two tabs opening the friends page at once agree on one link. False if it
   * had changed, or the new code is already someone else's.
   */
  setInviteCode(accountId: string, code: string, previous: string | null): Promise<boolean>;
  /** Account ids of this account's friends, both directions. */
  friendIds(accountId: string): Promise<string[]>;
  /** Make two accounts friends. Already friends is fine. */
  addFriendship(a: string, b: string): Promise<void>;
  removeFriendship(a: string, b: string): Promise<void>;
  /** Guesses by any of these players on any of these questions. */
  guessesForPlayers(playerIds: readonly string[], questionIds: readonly string[]): Promise<Guess[]>;

  insertSuggestion(suggestion: Omit<Suggestion, "id">): Promise<Suggestion>;
  /** How many suggestions this player has sent at or after `since`. */
  suggestionCountSince(playerId: string, since: Date): Promise<number>;
  /** The newest suggestions first. */
  recentSuggestions(limit: number): Promise<Suggestion[]>;
}
