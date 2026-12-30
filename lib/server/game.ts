import "server-only";
import {
  EARLY_SHEEP_THRESHOLD,
  MAX_QUESTION_SCORE,
  QUESTIONS_PER_DAY,
  STATS_TTL_MS,
  addDays,
  countsOf,
  crowdMedian,
  dayTierOf,
  longestStreak,
  summarizeHistory,
  gameDateOf,
  histogram,
  histogramRange,
  HISTOGRAM_BUCKETS,
  nextGameDayStart,
  overallTierOf,
  percentBelow,
  playerDays,
  puzzleNumber,
  rankBoard,
  scoreGuess,
  finalShareText,
  shareText,
  streakOf,
  scoreHill,
  teaserPrompt,
  tierOf,
  topPercent,
  validateGuess,
  type GameDate,
} from "@/lib/game";
import type {
  ApiError,
  FriendsBoard,
  HistoryDay,
  HistoryResponse,
  PastDayResponse,
  ResultsResponse,
  RevealResponse,
  TodayResponse,
  YesterdayRecap,
} from "@/lib/api-types";
import { circleOf, friendGuesses, type FriendGuessRow } from "./friends";
import type { DailyResult, DayStats, Guess, Question, QuestionStats, Store } from "./store";

export type Outcome<T> = { ok: true; data: T } | { ok: false; status: number; error: ApiError };

const ok = <T>(data: T): Outcome<T> => ({ ok: true, data });
const err = (status: number, code: ApiError["code"], error: string): Outcome<never> => ({
  ok: false,
  status,
  error: { error, code },
});

const NOT_FOUND = () => err(404, "not_found", "No such question.");

const isFresh = (updatedAt: string, now: Date) =>
  now.getTime() - new Date(updatedAt).getTime() < STATS_TTL_MS;

// ---------------------------------------------------------------- crowd stats

const buildQuestionStats = (
  question: Question,
  values: readonly number[],
  final: boolean,
  now: Date,
): QuestionStats => {
  // `?? null`: rows read before the crowd_estimate column exists have no such field at all.
  const median = crowdMedian(values, question.crowd_estimate ?? null);
  return {
    question_id: question.id,
    median,
    guess_count: values.length,
    histogram: histogram(values, median).counts,
    score_counts: countsOf(values.map((v) => scoreGuess(v, median)), MAX_QUESTION_SCORE),
    final,
    updated_at: now.toISOString(),
  };
};

/** Recomputes already running on this server instance, so concurrent requests share one. */
const inFlight = new Map<string, Promise<unknown>>();
const once = <T>(key: string, work: () => Promise<T>): Promise<T> => {
  const running = inFlight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = work().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
};

/**
 * The live crowd stats for a question. Cached for 30s once a question has
 * enough guesses; early-sheep questions are cheap so they're always fresh.
 * When the cache goes stale, one request (across all instances) claims the
 * refresh and recomputes; everyone else keeps serving the cached numbers.
 */
const liveQuestionStats = async (store: Store, question: Question, now: Date) => {
  const questionId = question.id;
  const stored = await store.questionStats(questionId);
  // Stats saved with an older histogram layout are rebuilt (keeping `final`).
  const cached = stored && stored.histogram.length === HISTOGRAM_BUCKETS ? stored : null;
  const wasFinal = stored?.final ?? false;
  if (cached && (cached.final || (cached.guess_count >= EARLY_SHEEP_THRESHOLD && isFresh(cached.updated_at, now)))) {
    return cached;
  }
  if (cached && cached.guess_count >= EARLY_SHEEP_THRESHOLD) {
    const won = await store.claimQuestionStatsRefresh(questionId, cached.updated_at, now);
    if (!won) return cached;
  }
  return once(`q:${questionId}`, async () => {
    const values = await store.guessValues(questionId);
    if (values.length === 0) return null;
    const stats = buildQuestionStats(question, values, wasFinal, now);
    await store.saveQuestionStats(stats);
    return stats;
  });
};

const maxTotalFor = (questions: readonly Question[]) =>
  MAX_QUESTION_SCORE * questions.filter((q) => !q.voided).length;

const liveDayStats = async (
  store: Store,
  date: GameDate,
  questionCount: number,
  now: Date,
): Promise<DayStats> => {
  const cached = await store.dayStats(date);
  if (cached && (cached.final || isFresh(cached.updated_at, now))) return cached;
  // Same single-refresher rule as question stats.
  if (cached && !(await store.claimDayStatsRefresh(date, cached.updated_at, now))) return cached;
  return once(`d:${date}`, async () => {
    const totals = await store.dailyTotals(date, questionCount);
    const stats: DayStats = {
      game_date: date,
      total_counts: countsOf(totals, MAX_QUESTION_SCORE * QUESTIONS_PER_DAY),
      player_count: totals.length,
      final: false,
      updated_at: now.toISOString(),
    };
    await store.saveDayStats(stats);
    return stats;
  });
};

// ---------------------------------------------------------------- helpers

/** Final score once locked; until then, against the live median (falling back to the stored provisional). */
const scoreOf = (guess: Guess, stats: QuestionStats | null): number =>
  guess.final_score ?? (stats ? scoreGuess(guess.value, stats.median) : (guess.provisional_score ?? 0));

/** Recompute and store this player's running total for the day. */
const refreshDailyResult = async (store: Store, playerId: string, questions: readonly Question[]) => {
  if (questions.length === 0) return;
  const guesses = await store.playerGuesses(playerId, questions.map((q) => q.id));
  const voided = new Set(questions.filter((q) => q.voided).map((q) => q.id));
  const scored = guesses.map((g) => ({ ...g, score: g.final_score ?? g.provisional_score ?? 0 }));
  const [day] = playerDays(scored, voided);
  if (!day) return;
  await store.upsertDailyResults([
    { ...day, game_date: questions[0].game_date, locked: guesses.every((g) => g.final_score !== null) },
  ]);
};

/**
 * Friends' guesses on questions this player has answered (#12). Pass only
 * answered questions. A nice-to-have: if it fails, the reveal still loads.
 */
const friendsOn = (store: Store, playerId: string, answeredIds: readonly string[]) =>
  friendGuesses(store, playerId, answeredIds).catch((e: unknown) => {
    console.error("[flock] friends' guesses failed", e);
    return new Map<string, FriendGuessRow[]>();
  });

const buildReveal = (
  question: Question,
  guess: Guess,
  stats: QuestionStats,
  friends: readonly FriendGuessRow[] = [],
): RevealResponse => {
  const score = scoreOf(guess, stats);
  const early = stats.guess_count < EARLY_SHEEP_THRESHOLD;
  return {
    questionId: question.id,
    position: question.position,
    prompt: question.prompt,
    unit: question.unit,
    guess: guess.value,
    score,
    tier: tierOf(score).id,
    median: stats.median,
    actual: question.actual_answer,
    histogram: { ...histogramRange(stats.median), counts: stats.histogram },
    guessCount: stats.guess_count,
    percentile: early ? null : percentBelow(scoreGuess(guess.value, stats.median), stats.score_counts),
    early,
    provisional: !stats.final,
    voided: question.voided,
    friends: friends.map((f) => ({ name: f.name, guess: f.guess.value, score: scoreOf(f.guess, stats) })),
  };
};

/** A question the player may interact with: exists and isn't in the future. */
const visibleQuestion = async (store: Store, questionId: string, today: GameDate) => {
  if (typeof questionId !== "string" || questionId.length === 0 || questionId.length > 64) return null;
  const q = await store.question(questionId);
  // Future questions are indistinguishable from missing ones.
  return q && q.game_date <= today ? q : null;
};

/**
 * How the player finished yesterday, once the end-of-day job has locked it.
 * Null if they didn't play every question yesterday, or it isn't final yet.
 * Totals, rank and the player's own tiles only: no answers or per-question crowd data.
 */
const yesterdayRecap = async (
  store: Store,
  playerId: string,
  today: GameDate,
  siteUrl: string,
): Promise<YesterdayRecap | null> => {
  const date = addDays(today, -1);
  const history = await store.playerDailyResults(playerId);
  const mine = history.find((r) => r.game_date === date);
  if (!mine || !mine.locked || mine.answered < QUESTIONS_PER_DAY) return null;
  const [day, questions] = await Promise.all([store.dayStats(date), store.questionsForDate(date)]);
  if (!day?.final) return null;
  const ranked = day.player_count >= EARLY_SHEEP_THRESHOLD;
  const guesses = await store.playerGuesses(playerId, questions.map((q) => q.id));
  const finals = new Map(guesses.map((g) => [g.question_id, g.final_score ?? 0]));
  const recap = {
    puzzle: puzzleNumber(date),
    date,
    total: mine.total,
    maxTotal: maxTotalFor(questions),
    topPercent: ranked ? topPercent(percentBelow(mine.total, day.total_counts)) : null,
    players: day.player_count,
  };
  return {
    ...recap,
    shareText: finalShareText({
      ...recap,
      marks: questions.map((q) => (q.voided ? "voided" : tierOf(finals.get(q.id) ?? 0).id)),
      url: siteUrl,
    }),
  };
};

// ---------------------------------------------------------------- API

export const getToday = async (store: Store, playerId: string, now: Date, siteUrl: string): Promise<TodayResponse> => {
  const date = gameDateOf(now);
  const questions = await store.questionsForDate(date);
  const ids = questions.map((q) => q.id);
  const [counts, mine, yesterday] = await Promise.all([
    store.guessCounts(ids),
    store.playerGuesses(playerId, ids),
    // A nice-to-have: if it fails, today's game still loads, just without the card.
    yesterdayRecap(store, playerId, date, siteUrl).catch((e: unknown) => {
      console.error("[flock] yesterday recap failed", e);
      return null;
    }),
  ]);
  const answered = new Set(mine.map((g) => g.question_id));
  return {
    yesterday,
    puzzle: puzzleNumber(date),
    date,
    nextPuzzleAt: nextGameDayStart(now).toISOString(),
    // Only what's needed to ask the question: no answer, no crowd data.
    questions: questions.map((q) => ({
      id: q.id,
      position: q.position,
      prompt: q.prompt,
      unit: q.unit,
      min: q.min_valid,
      max: q.max_valid,
      guessCount: counts[q.id] ?? 0,
      answered: answered.has(q.id),
    })),
  };
};

export const submitGuess = async (
  store: Store,
  playerId: string,
  questionId: unknown,
  rawValue: unknown,
  now: Date,
): Promise<Outcome<RevealResponse>> => {
  const today = gameDateOf(now);
  if (typeof questionId !== "string") return NOT_FOUND();
  const question = await visibleQuestion(store, questionId, today);
  if (!question) return NOT_FOUND();
  if (question.game_date < today) return err(410, "closed", "That pasture has closed for the day.");

  const check = validateGuess(rawValue, question);
  if (!check.ok) return err(400, "invalid", check.error);

  const inserted = await store.insertGuess({ question_id: question.id, player_id: playerId, value: check.value });
  if (inserted === "duplicate") return err(409, "duplicate", "You've already grazed here.");

  const stats = await liveQuestionStats(store, question, now);
  if (!stats) throw new Error("Stats missing right after inserting a guess");
  const provisional = scoreGuess(check.value, stats.median);
  await store.setProvisionalScore(inserted.id, provisional);

  const questions = await store.questionsForDate(question.game_date);
  const [friends] = await Promise.all([
    friendsOn(store, playerId, [question.id]),
    refreshDailyResult(store, playerId, questions),
  ]);

  return ok(buildReveal(question, { ...inserted, provisional_score: provisional }, stats, friends.get(question.id)));
};

export const getReveal = async (
  store: Store,
  playerId: string,
  questionId: string,
  now: Date,
): Promise<Outcome<RevealResponse>> => {
  const question = await visibleQuestion(store, questionId, gameDateOf(now));
  if (!question) return NOT_FOUND();
  const [guess] = await store.playerGuesses(playerId, [question.id]);
  // Crowd data and the answer only for questions this player has answered.
  if (!guess) return NOT_FOUND();
  const [stats, friends] = await Promise.all([
    liveQuestionStats(store, question, now),
    friendsOn(store, playerId, [question.id]),
  ]);
  if (!stats) return NOT_FOUND();
  return ok(buildReveal(question, guess, stats, friends.get(question.id)));
};

/** The player's current streak, counted the same way as on the results screen. */
export const getStreak = async (store: Store, playerId: string, now: Date): Promise<number> => {
  const history = await store.playerDailyResults(playerId);
  const completed = history.filter((r) => r.answered >= QUESTIONS_PER_DAY).map((r) => r.game_date);
  return streakOf(completed, gameDateOf(now));
};

/** A locked day as the history shows it: totals, tier and final rank. */
const historyDayOf = (r: DailyResult, questions: readonly Question[], day: DayStats | undefined): HistoryDay => {
  const complete = r.answered >= QUESTIONS_PER_DAY;
  const ranked = complete && day?.final === true && day.player_count >= EARLY_SHEEP_THRESHOLD;
  return {
    date: r.game_date,
    puzzle: puzzleNumber(r.game_date),
    total: r.total,
    maxTotal: maxTotalFor(questions),
    answered: r.answered,
    complete,
    tier: complete ? dayTierOf(r.total, questions.filter((q) => !q.voided).length).id : null,
    topPercent: ranked ? topPercent(percentBelow(r.total, day.total_counts)) : null,
  };
};

/**
 * The player's past days, newest first: only days the end-of-day job has
 * locked, so every number here is final. Today shows on the results screen.
 */
export const getHistory = async (store: Store, playerId: string, now: Date): Promise<HistoryResponse> => {
  const today = gameDateOf(now);
  const results = await store.playerDailyResults(playerId);
  const completed = results.filter((r) => r.answered >= QUESTIONS_PER_DAY).map((r) => r.game_date);
  const past = results
    .filter((r) => r.locked && r.game_date < today)
    .sort((a, b) => b.game_date.localeCompare(a.game_date));
  const dates = past.map((r) => r.game_date);
  const [questions, stats] = await Promise.all([store.questionsForDates(dates), store.dayStatsFor(dates)]);
  const statsByDate = new Map(stats.map((d) => [d.game_date, d]));
  const questionsByDate = new Map<GameDate, Question[]>();
  for (const q of questions) questionsByDate.set(q.game_date, [...(questionsByDate.get(q.game_date) ?? []), q]);

  const days = past.map((r) => historyDayOf(r, questionsByDate.get(r.game_date) ?? [], statsByDate.get(r.game_date)));
  const summary = summarizeHistory(days);
  return {
    today,
    days,
    played: summary.played,
    average: summary.average,
    best: summary.best && { ...summary.best, puzzle: puzzleNumber(summary.best.date) },
    streak: streakOf(completed, today),
    longestStreak: longestStreak(completed),
  };
};

const GAME_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One past day in full, for the history page: the player's final reveal for
 * each question they answered. Only locked days they played: today, future
 * days, unplayed days and days not locked yet are all the same 404, and a
 * question they skipped shows only its position, never its prompt or answer.
 */
export const getPastDay = async (
  store: Store,
  playerId: string,
  date: string,
  now: Date,
): Promise<Outcome<PastDayResponse>> => {
  const NO_DAY = () => err(404, "not_found", "No such day in your history.");
  if (typeof date !== "string" || !GAME_DATE.test(date) || date >= gameDateOf(now)) return NO_DAY();
  const results = await store.playerDailyResults(playerId);
  const played = results
    .filter((r) => r.locked && r.game_date < gameDateOf(now))
    .map((r) => r.game_date)
    .sort();
  const mine = results.find((r) => r.game_date === date);
  if (!mine || !played.includes(date)) return NO_DAY();

  const [questions, [day]] = await Promise.all([store.questionsForDate(date), store.dayStatsFor([date])]);
  const guesses = await store.playerGuesses(playerId, questions.map((q) => q.id));
  const byQuestion = new Map(guesses.map((g) => [g.question_id, g]));
  // Only the questions this player answered that day.
  const friends = await friendsOn(store, playerId, guesses.map((g) => g.question_id));
  const reveals: RevealResponse[] = [];
  const unanswered: number[] = [];
  for (const q of questions) {
    const guess = byQuestion.get(q.id);
    const stats = guess ? await liveQuestionStats(store, q, now) : null;
    if (guess && stats) reveals.push(buildReveal(q, guess, stats, friends.get(q.id)));
    else unanswered.push(q.position);
  }
  const i = played.indexOf(date);
  return ok({
    day: historyDayOf(mine, questions, day),
    questions: reveals,
    unanswered,
    previous: played[i - 1] ?? null,
    next: played[i + 1] ?? null,
  });
};

export const getResults = async (
  store: Store,
  playerId: string,
  now: Date,
  siteUrl: string,
): Promise<Outcome<ResultsResponse>> => {
  const date = gameDateOf(now);
  const questions = await store.questionsForDate(date);
  if (questions.length === 0) return err(404, "no_puzzle", "No puzzle today.");
  const ids = questions.map((q) => q.id);
  const guesses = await store.playerGuesses(playerId, ids);
  if (guesses.length < questions.length) {
    return err(409, "unfinished", "Finish today's pastures first.");
  }
  const byQuestion = new Map(guesses.map((g) => [g.question_id, g]));
  const stats = await Promise.all(questions.map((q) => liveQuestionStats(store, q, now)));

  // Unlocked scores follow the live median. Save any that moved so today's ranks use them.
  let moved = false;
  for (const [i, q] of questions.entries()) {
    const g = byQuestion.get(q.id);
    if (!g || g.final_score !== null) continue;
    const live = scoreOf(g, stats[i]);
    if (live !== g.provisional_score) {
      await store.setProvisionalScore(g.id, live);
      moved = true;
    }
  }
  if (moved) await refreshDailyResult(store, playerId, questions);

  const rows = questions.map((q, i) => {
    const g = byQuestion.get(q.id);
    if (!g) throw new Error("Guess missing after completeness check");
    const score = scoreOf(g, stats[i]);
    return {
      questionId: q.id,
      position: q.position,
      prompt: q.prompt,
      unit: q.unit,
      guess: g.value,
      score,
      tier: tierOf(score).id,
      voided: q.voided,
    };
  });
  const countedScores = rows.filter((r) => !r.voided).map((r) => r.score);
  const total = countedScores.reduce((sum, s) => sum + s, 0);
  const maxTotal = maxTotalFor(questions);
  const locked = guesses.every((g) => g.final_score !== null);
  const early = stats.some((st) => (st?.guess_count ?? 0) < EARLY_SHEEP_THRESHOLD);

  const [day, history, friends] = await Promise.all([
    liveDayStats(store, date, questions.length, now),
    store.playerDailyResults(playerId),
    friendsBoard(store, playerId, questions, stats, total),
  ]);
  const completed = history.filter((r) => r.answered >= QUESTIONS_PER_DAY).map((r) => r.game_date);
  const showTop = !early && day.player_count >= EARLY_SHEEP_THRESHOLD;
  const puzzle = puzzleNumber(date);
  const top = showTop ? topPercent(percentBelow(total, day.total_counts)) : null;
  const streak = streakOf([...completed, date], date);

  return ok({
    puzzle,
    date,
    questions: rows,
    total,
    maxTotal,
    overallTier: overallTierOf(countedScores).id,
    topPercent: top,
    hill: showTop ? { heights: scoreHill(day.total_counts, maxTotal), players: day.player_count } : null,
    streak,
    locked,
    early,
    shareText: shareText({
      puzzle,
      total,
      maxTotal,
      marks: rows.map((r) => (r.voided ? "voided" : r.tier)),
      url: siteUrl,
      topPercent: top,
      streak,
      teaser: teaserPrompt(rows),
    }),
    nextPuzzleAt: nextGameDayStart(now).toISOString(),
    friends,
  });
};

/**
 * Today's friends leaderboard, for someone who has finished the day (the
 * results screen only loads then). Friends' totals use the same live medians
 * as yours, so everyone is scored alike until midnight locks it. Null when
 * signed out, or if it couldn't be read: the results still load.
 */
const friendsBoard = async (
  store: Store,
  playerId: string,
  questions: readonly Question[],
  stats: readonly (QuestionStats | null)[],
  myTotal: number,
): Promise<FriendsBoard | null> => {
  try {
    const circle = await circleOf(store, playerId);
    if (!circle) return null;
    const statsById = new Map(questions.map((q, i) => [q.id, stats[i]]));
    const names = new Map(circle.friends.map((f) => [f.player_id, f.display_name ?? "A friend"]));
    const guesses = await store.guessesForPlayers([...names.keys()], questions.map((q) => q.id));
    const voided = new Set(questions.filter((q) => q.voided).map((q) => q.id));
    const days = playerDays(
      guesses.map((g) => ({ ...g, score: scoreOf(g, statsById.get(g.question_id) ?? null) })),
      voided,
    );
    const rows = rankBoard(
      [
        { name: "You", you: true, total: myTotal, answered: questions.length },
        ...days.map((d) => ({ name: names.get(d.player_id) ?? "A friend", you: false, total: d.total, answered: d.answered })),
      ],
      questions.length,
    );
    return { rows, friendCount: circle.friends.length };
  } catch (e) {
    console.error("[flock] friends leaderboard failed", e);
    return null;
  }
};

// ---------------------------------------------------------------- end of day

export interface FinalizeSummary {
  date: GameDate;
  questions: number;
  guesses: number;
  /** Sheep who answered at least one question. */
  players: number;
  /** Sheep who answered every question. */
  finished: number;
  /** Highest final total among finished sheep; null if nobody finished. */
  bestTotal: number | null;
}

/** One log line per finalized day. Counts and totals only, never player ids. */
export const describeFinalize = (s: FinalizeSummary): string =>
  `[flock] finalized ${s.date}: ${s.questions} questions, ${s.guesses} guesses, ` +
  `${s.players} players, ${s.finished} finished, best total ${s.bestTotal ?? "none"}`;

/** Final medians, final scores and locked daily results for one finished day. */
export const finalizeDay = async (store: Store, date: GameDate, now: Date): Promise<FinalizeSummary> => {
  const questions = await store.questionsForDate(date);
  const voided = new Set(questions.filter((q) => q.voided).map((q) => q.id));
  const scored: { player_id: string; question_id: string; score: number }[] = [];
  let guessCount = 0;

  for (const q of questions) {
    const guesses = await store.guessesForQuestion(q.id);
    if (guesses.length === 0) continue;
    guessCount += guesses.length;
    const stats = buildQuestionStats(q, guesses.map((g) => g.value), true, now);
    const finals = guesses.map((g) => ({ ...g, final_score: scoreGuess(g.value, stats.median) }));
    await store.saveFinalScores(finals);
    await store.saveQuestionStats(stats);
    for (const g of finals) scored.push({ player_id: g.player_id, question_id: g.question_id, score: g.final_score });
  }

  const days = playerDays(scored, voided);
  await store.upsertDailyResults(days.map((d) => ({ ...d, game_date: date, locked: true })));
  const complete = days.filter((d) => d.answered >= questions.length).map((d) => d.total);
  await store.saveDayStats({
    game_date: date,
    total_counts: countsOf(complete, MAX_QUESTION_SCORE * QUESTIONS_PER_DAY),
    player_count: complete.length,
    final: true,
    updated_at: now.toISOString(),
  });
  return {
    date,
    questions: questions.length,
    guesses: guessCount,
    players: days.length,
    finished: complete.length,
    bestTotal: complete.length > 0 ? Math.max(...complete) : null,
  };
};

/** Finalize every finished day (last two weeks) that isn't locked yet. Idempotent. */
export const finalizePastDays = async (store: Store, now: Date): Promise<FinalizeSummary[]> => {
  const today = gameDateOf(now);
  const dates = await store.questionDates(addDays(today, -14), today);
  const done: FinalizeSummary[] = [];
  for (const date of dates) {
    const day = await store.dayStats(date);
    if (day?.final) continue;
    done.push(await finalizeDay(store, date, now));
  }
  return done;
};
