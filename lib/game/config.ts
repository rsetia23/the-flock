/** Day 1 of The Flock. Puzzle number = days since this date + 1. */
export const LAUNCH_DATE = "2026-12-12";

/** A game day runs midnight to midnight in this zone. */
export const GAME_TZ = "America/New_York";

export const QUESTIONS_PER_DAY = 5;
export const MAX_QUESTION_SCORE = 100;

/** Below this many guesses a question is "early sheep": provisional, no percentile. */
export const EARLY_SHEEP_THRESHOLD = 20;

/**
 * Below this many guesses a question's score is held back: with a tiny crowd
 * the median is mostly your own guess, so the first sheep would score 100.
 */
export const SCORE_THRESHOLD = 10;

/** The live median is recomputed at most this often. */
export const STATS_TTL_MS = 30_000;

/** Histogram buckets, spanning median/1000 to median×1000 (12 per decade). */
export const HISTOGRAM_BUCKETS = 72;
export const HISTOGRAM_DECADES = 3; // each side of the median

/** Most crowd columns drawn on the reveal graph. */
export const MAX_GRAPH_COLUMNS = 24;

/** Below this many guesses every guess counts: the IQR troll filter needs a real crowd. */
export const TROLL_FILTER_MIN_GUESSES = 8;

/**
 * Guess submissions allowed per window. Players are limited tightly (5 guesses a
 * day is normal play). The IP limit is only a flood guard: on campus Wi-Fi and
 * phone networks, hundreds of players can share one public IP.
 */
export const RATE_LIMIT = {
  perPlayer: { max: 15, windowMs: 60_000 },
  perIp: { max: 300, windowMs: 60_000 },
} as const;
