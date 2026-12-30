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
  /** Played after the day closed (#20): scored against the final median, never part of the crowd. */
  late: boolean;
  /** Friends who answered this question too. Empty when signed out or friendless. */
  friends: FriendGuess[];
}

/** A friend's guess on a question you've answered: never sent for one you haven't. */
export interface FriendGuess {
  name: string;
  guess: number;
  /** Live until the end-of-day job locks it, like yours. */
  score: number;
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
  /** Today's friends leaderboard. Null when signed out. */
  friends: FriendsBoard | null;
}

export interface FriendsBoard {
  /** You and every friend who has answered at least one question today. */
  rows: FriendsBoardRow[];
  /** How many friends you have, playing today or not. */
  friendCount: number;
}

export interface FriendsBoardRow {
  /** "You" for your own row. */
  name: string;
  you: boolean;
  total: number;
  answered: number;
  finished: boolean;
  /** 1 = best among friends who finished; ties share. Null while still grazing. */
  rank: number | null;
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
  /** On-time and late scores together. */
  total: number;
  maxTotal: number;
  /** Questions answered that day, on time or late. */
  answered: number;
  /** How many of those were answered late (#20). Late plays never count toward streaks, stats or ranks. */
  late: number;
  /**
   * Answered every question on time. Only these days count toward the streak
   * and the stats, and only these have a rank.
   */
  complete: boolean;
  /** Set once every question is answered, on time or late. */
  tier: TierId | null;
  /** Final "Top X%". Null unless complete on time, or when too few sheep finished. */
  topPercent: number | null;
  /** For a day finished partly or fully late: where it would have placed. Null otherwise. */
  wouldHavePlaced: number | null;
}

export interface HistoryResponse {
  /** Today's game date (New York), so the calendar doesn't depend on the device's clock or zone. */
  today: string;
  /** Past days the end-of-day job has locked and days played late, newest first. Today is never here. */
  days: HistoryDay[];
  /** Days completed on time. */
  played: number;
  /** Mean total over days completed on time. Null before the first one. */
  average: number | null;
  best: { date: string; puzzle: number; total: number } | null;
  streak: number;
  longestStreak: number;
  /** Playing missed days is for signed-in players. */
  signedIn: boolean;
  /** Closed days this player can still play late: missed, or left unfinished. Empty when signed out. */
  playable: string[];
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
  /** Unanswered questions can be played late: "sign_in" when signed out, "no" when none are left. */
  playLate: "yes" | "sign_in" | "no";
}

/** A closed day to play late (#20): the questions, as for today. No answers, no crowd data. */
export interface LateDayResponse {
  puzzle: number;
  date: string;
  /** guessCount is the day's final count of sheep. */
  questions: TodayQuestion[];
}

/** Whether this browser is signed in (its player has an account). */
export interface AccountResponse {
  signedIn: boolean;
  /** The Google account's email, from Supabase. Null when signed out. */
  email: string | null;
}

/** The friends page. */
export interface FriendsResponse {
  signedIn: boolean;
  /** Your name as friends see it. Null until you pick one. */
  name: string | null;
  /** Your invite link. Null until you've picked a name. */
  inviteUrl: string | null;
  friends: Friend[];
  /** Most friends an account can have. */
  max: number;
}

export interface Friend {
  /** Opaque id, for removing them. */
  id: string;
  name: string;
}

/**
 * What an invite link leads to. The inviter's name is only sent to someone
 * signed in, so a link passed around doesn't show it to everyone.
 */
export interface FriendInviteResponse {
  status:
    | "signed_out"
    /** Signed in and free to add them. */
    | "can_join"
    /** Your own link. */
    | "self"
    /** Already friends (or just became friends). */
    | "friends"
    /** You have the most friends allowed. */
    | "full"
    /** They have the most friends allowed. */
    | "their_full";
  /** The inviter's name. Null when signed out. */
  inviter: string | null;
  /** Signed in but haven't picked a name yet: the page asks for one. */
  needsName: boolean;
}

export interface SuggestionResponse {
  saved: true;
}

export interface ApiError {
  error: string;
  code?: "not_found" | "closed" | "invalid" | "duplicate" | "rate_limited" | "unfinished" | "no_puzzle" | "signed_out" | "full";
}
