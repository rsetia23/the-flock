import type { Histogram, TierId } from "@/lib/game";

/** Shapes returned by the API. Shared by route handlers and the client. */

export interface TodayQuestion {
  id: string;
  position: number;
  prompt: string;
  unit: string;
  min: number;
  max: number;
  /** How many sheep have answered so far (a count only, never the distribution). */
  guessCount: number;
  answered: boolean;
}

export interface TodayResponse {
  puzzle: number;
  date: string;
  /** ISO time the next puzzle unlocks. */
  nextPuzzleAt: string;
  /** Empty if no puzzle is scheduled today. */
  questions: TodayQuestion[];
  /** Set for a while after The Flock moves to a new domain. */
  move?: MoveNotice;
  /** The player's locked result from yesterday, if they finished it. */
  yesterday: YesterdayRecap | null;
}

export interface YesterdayRecap {
  puzzle: number;
  date: string;
  total: number;
  maxTotal: number;
  /** Final "Top X%". Null if too few sheep finished that day. */
  topPercent: number | null;
  /** Sheep who finished that day. */
  players: number;
  /** Share text for the locked result: total, tiles, rank. No prompts or answers. */
  shareText: string;
}

export interface MoveNotice {
  /** The new domain, e.g. "playtheflock.com". */
  newHost: string;
  /** Old-domain link that brings this browser's streak over. */
  restoreUrl: string;
  /** This player's current streak, for "Your 5-day streak came with you!". */
  streak: number;
}

export interface RevealResponse {
  questionId: string;
  position: number;
  prompt: string;
  unit: string;
  guess: number;
  /** Live until the end-of-day cron locks it; moves most while the flock is small. */
  score: number;
  tier: TierId;
  median: number;
  actual: number;
  histogram: Histogram;
  guessCount: number;
  /** "Closer than X% of sheep". Null while early sheep (< EARLY_SHEEP_THRESHOLD guesses). */
  percentile: number | null;
  /** Under EARLY_SHEEP_THRESHOLD guesses: no percentile, and the score can still move a lot. */
  early: boolean;
  /** True until the end-of-day cron locks the score. */
  provisional: boolean;
  voided: boolean;
}

export interface ResultsQuestion {
  questionId: string;
  position: number;
  prompt: string;
  unit: string;
  guess: number;
  /** Live until the end-of-day cron locks it; moves most while the flock is small. */
  score: number;
  tier: TierId;
  voided: boolean;
}

export interface ResultsResponse {
  puzzle: number;
  date: string;
  questions: ResultsQuestion[];
  total: number;
  maxTotal: number;
  overallTier: TierId;
  /** "Top X% today". Null while too few sheep have finished. */
  topPercent: number | null;
  /** Today's totals as a hill (see scoreHill), shown with the rank. Null while too few sheep have finished. */
  hill: ScoreHill | null;
  streak: number;
  locked: boolean;
  early: boolean;
  shareText: string;
  nextPuzzleAt: string;
}

export interface ScoreHill {
  /** Heights 0..1, evenly spaced from 0 to maxTotal. */
  heights: number[];
  /** Sheep who have finished today. */
  players: number;
}

/** One past day on the history page. Totals and rank only: no prompts, guesses or answers. */
export interface HistoryDay {
  date: string;
  puzzle: number;
  total: number;
  maxTotal: number;
  /** Questions answered that day. */
  answered: number;
  /** Answered every question. Partly played days have no tier or rank and don't count toward the streak. */
  complete: boolean;
  tier: TierId | null;
  /** Final "Top X%". Null for a partly played day or when too few sheep finished. */
  topPercent: number | null;
}

export interface HistoryResponse {
  /** Today's game date (New York), so the calendar doesn't depend on the device's clock or zone. */
  today: string;
  /** Past days the end-of-day job has locked, newest first. Today is never here. */
  days: HistoryDay[];
  /** Completed days. */
  played: number;
  /** Mean total over completed days. Null before the first one. */
  average: number | null;
  best: { date: string; puzzle: number; total: number } | null;
  streak: number;
  longestStreak: number;
}

/** One locked past day in full: only the questions this player answered. */
export interface PastDayResponse {
  day: HistoryDay;
  /** Final reveals for the questions answered, in order. */
  questions: RevealResponse[];
  /** Positions of questions not answered that day. Their prompts and answers stay hidden. */
  unanswered: number[];
  /** Neighbouring days in this player's history, for stepping through it. */
  previous: string | null;
  next: string | null;
}

/** Whether this browser is signed in (its player has an account). */
export interface AccountResponse {
  signedIn: boolean;
  /** The Google account's email, from Supabase. Null when signed out. */
  email: string | null;
}

export interface SuggestionResponse {
  saved: true;
}

export interface ApiError {
  error: string;
  code?: "not_found" | "closed" | "invalid" | "duplicate" | "rate_limited" | "unfinished" | "no_puzzle";
}
