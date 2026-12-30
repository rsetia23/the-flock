import "server-only";
import {
  EARLY_SHEEP_THRESHOLD,
  LAUNCH_DATE,
  MAX_QUESTION_SCORE,
  QUESTIONS_PER_DAY,
  STATS_TTL_MS,
  addDays,
  combineDay,
  countedLate,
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
  wouldHavePlaced,
  type GameDate,
} from "@/lib/game";
import type {
  ApiError,
  FriendsBoard,
  HistoryDay,
  HistoryResponse,
  LateDayResponse,
  PastDayResponse,
  ResultsResponse,
  RevealResponse,
  TodayResponse,
  YesterdayRecap,
} from "@/lib/api-types";
import { circleOf, friendGuesses, type FriendGuessRow } from "./friends";
import type { DailyResult, DayStats, Guess, LateGuess, Question, QuestionStats, Store } from "./store";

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
  late = false,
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
    late,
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

/** A late guess in the shape buildReveal takes: its score is final. */
const lateAsGuess = (g: LateGuess): Guess => ({
  id: g.id,
  question_id: g.question_id,
  player_id: g.player_id,
  value: g.value,
  provisional_score: null,
  final_score: g.score,
  created_at: g.created_at,
});

/**
 * A past day as the history shows it: totals, tier and final rank. `late` is
 * the late guesses that still count (countedLate). Only a day finished on time
 * has a rank; one finished late gets "would have placed" instead.
 */
const historyDayOf = (
  date: GameDate,
  r: DailyResult | undefined,
  late: readonly LateGuess[],
  questions: readonly Question[],
  day: DayStats | undefined,
): HistoryDay => {
  const voided = new Set(questions.filter((q) => q.voided).map((q) => q.id));
  const combined = combineDay(r ?? null, late, voided);
  const complete = (r?.answered ?? 0) >= QUESTIONS_PER_DAY;
  const finished = combined.answered >= QUESTIONS_PER_DAY;
  const final = day?.final === true;
  const ranked = final && day.player_count >= EARLY_SHEEP_THRESHOLD;
  return {
    date,
    puzzle: puzzleNumber(date),
    total: combined.total,
    maxTotal: maxTotalFor(questions),
    answered: combined.answered,
    late: combined.late,
    complete,
    tier: finished ? dayTierOf(combined.total, questions.filter((q) => !q.voided).length).id : null,
    topPercent: complete && ranked && r ? topPercent(percentBelow(r.total, day.total_counts)) : null,
    wouldHavePlaced:
      finished && combined.late > 0 && final ? wouldHavePlaced(combined.total, day.total_counts, day.player_count) : null,
  };
};

/** Group items by game date. */
const byDate = <T>(items: readonly T[], dateOf: (item: T) => GameDate) => {
  const map = new Map<GameDate, T[]>();
  for (const item of items) map.set(dateOf(item), [...(map.get(dateOf(item)) ?? []), item]);
  return map;
};

/**
 * Every past day a player has in their history, with what it needs to show:
 * days locked by the end-of-day job, and days played late (#20). On-time
 * guesses win over late ones on the same question (see countedLate).
 */
const pastDaysOf = async (store: Store, playerId: string, today: GameDate) => {
  const [results, allLate] = await Promise.all([
    store.playerDailyResults(playerId),
    store.allPlayerLateGuesses(playerId),
  ]);
  const onTime = new Map(results.filter((r) => r.locked && r.game_date < today).map((r) => [r.game_date, r]));
  const lateByDate = byDate(
    allLate.filter((g) => g.game_date < today),
    (g) => g.game_date,
  );
  const dates = [...new Set([...onTime.keys(), ...lateByDate.keys()])].sort((a, b) => b.localeCompare(a));
  const [questions, stats] = await Promise.all([store.questionsForDates(dates), store.dayStatsFor(dates)]);
  const questionsByDate = byDate(questions, (q) => q.game_date);
  // Only days played both ways can clash: look up their on-time guesses.
  const mixed = dates.filter((d) => onTime.has(d) && lateByDate.has(d));
  const mixedIds = mixed.flatMap((d) => (questionsByDate.get(d) ?? []).map((q) => q.id));
  const answeredOnTime = new Set((await store.playerGuesses(playerId, mixedIds)).map((g) => g.question_id));
  const lateCounted = new Map([...lateByDate].map(([d, late]) => [d, countedLate(answeredOnTime, late)]));
  const statsByDate = new Map(stats.map((d) => [d.game_date, d]));
  return {
    results,
    dates,
    questionsByDate,
    statsByDate,
    onTime,
    lateCounted,
    dayOf: (date: GameDate) =>
      historyDayOf(
        date,
        onTime.get(date),
        lateCounted.get(date) ?? [],
        questionsByDate.get(date) ?? [],
        statsByDate.get(date),
      ),
  };
};

/**
 * Closed days a signed-in player can still play late: finalized, since launch,
 * and not every question answered. Days with no questions never show up.
 */
const playableDates = async (store: Store, today: GameDate, answeredByDate: ReadonlyMap<GameDate, number>) => {
  const dates = await store.questionDates(LAUNCH_DATE, today);
  const stats = await store.dayStatsFor(dates);
  return stats
    .filter((d) => d.final && (answeredByDate.get(d.game_date) ?? 0) < QUESTIONS_PER_DAY)
    .map((d) => d.game_date)
    .sort((a, b) => b.localeCompare(a));
};

/**
 * The player's past days, newest first: only days the end-of-day job has
 * locked, so every number here is final. Today shows on the results screen.
 */
export const getHistory = async (store: Store, playerId: string, now: Date): Promise<HistoryResponse> => {
  const today = gameDateOf(now);
  const [past, account] = await Promise.all([pastDaysOf(store, playerId, today), store.accountByPlayer(playerId)]);
  // Streaks count on-time days only: a late play never keeps one going.
  const completed = past.results.filter((r) => r.answered >= QUESTIONS_PER_DAY).map((r) => r.game_date);
  const days = past.dates.map(past.dayOf);
  // Late plays stay out of the stats too: days played, average and best are on-time only.
  const summary = summarizeHistory(days);
  return {
    today,
    days,
    played: summary.played,
    average: summary.average,
    best: summary.best && { ...summary.best, puzzle: puzzleNumber(summary.best.date) },
    streak: streakOf(completed, today),
    longestStreak: longestStreak(completed),
    signedIn: account !== null,
    playable: account ? await playableDates(store, today, new Map(days.map((d) => [d.date, d.answered]))) : [],
  };
};

const GAME_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One past day in full, for the history page: the player's final reveal for
 * each question they answered, on time or late. Only locked days they played:
 * today, future days, unplayed days and days not locked yet are all the same
 * 404, and a question they skipped shows only its position, never its prompt
 * or answer.
 */
export const getPastDay = async (
  store: Store,
  playerId: string,
  date: string,
  now: Date,
): Promise<Outcome<PastDayResponse>> => {
  const NO_DAY = () => err(404, "not_found", "No such day in your history.");
  const today = gameDateOf(now);
  if (typeof date !== "string" || !GAME_DATE.test(date) || date >= today) return NO_DAY();
  const past = await pastDaysOf(store, playerId, today);
  if (!past.dates.includes(date)) return NO_DAY();

  const questions = past.questionsByDate.get(date) ?? [];
  const ids = questions.map((q) => q.id);
  const [guesses, account] = await Promise.all([store.playerGuesses(playerId, ids), store.accountByPlayer(playerId)]);
  const byQuestion = new Map(guesses.map((g) => [g.question_id, g]));
  const lateByQuestion = new Map((past.lateCounted.get(date) ?? []).map((g) => [g.question_id, g]));
  // Only the questions this player answered that day.
  const friends = await friendsOn(store, playerId, [...byQuestion.keys(), ...lateByQuestion.keys()]);
  const reveals: RevealResponse[] = [];
  const unanswered: number[] = [];
  for (const q of questions) {
    const guess = byQuestion.get(q.id);
    const late = lateByQuestion.get(q.id);
    const stats = guess || late ? await liveQuestionStats(store, q, now) : null;
    if (guess && stats) reveals.push(buildReveal(q, guess, stats, friends.get(q.id)));
    else if (late && stats) reveals.push(buildReveal(q, lateAsGuess(late), stats, friends.get(q.id), true));
    else unanswered.push(q.position);
  }
  const oldestFirst = [...past.dates].reverse();
  const i = oldestFirst.indexOf(date);
  const canFinish = unanswered.length > 0 && past.statsByDate.get(date)?.final === true;
  return ok({
    day: past.dayOf(date),
    questions: reveals,
    unanswered,
    previous: oldestFirst[i - 1] ?? null,
    next: oldestFirst[i + 1] ?? null,
    playLate: !canFinish ? "no" : account ? "yes" : "sign_in",
  });
};

// ---------------------------------------------------------------- playing past days late (#20)

const NO_LATE_DAY = () => err(404, "not_found", "No such day to play.");
const SIGNED_OUT_LATE = () => err(401, "signed_out", "Sign in to play past days.");

/**
 * A day that can be played late: since launch, before today, and locked by
 * the end-of-day job. Its questions with final crowd stats: a question nobody
 * answered on time has no median to score against, so it can't be played.
 * Null for anything else, so today, the future and junk all look missing.
 */
const closedDay = async (store: Store, date: unknown, now: Date) => {
  if (typeof date !== "string" || !GAME_DATE.test(date) || date < LAUNCH_DATE || date >= gameDateOf(now)) return null;
  const day = await store.dayStats(date);
  if (!day?.final) return null;
  const questions = await store.questionsForDate(date);
  const stats = await Promise.all(questions.map((q) => store.questionStats(q.id)));
  const playable = questions.flatMap((q, i) => {
    const st = stats[i];
    return st?.final ? [{ question: q, stats: st }] : [];
  });
  return playable.length > 0 ? { date, playable } : null;
};

/**
 * A closed day's questions, to play the ones this player missed. Prompts,
 * units and the final count of sheep only: answers and crowd data come back
 * one question at a time, after a guess (submitLateGuess).
 */
export const getLateDay = async (
  store: Store,
  playerId: string,
  date: unknown,
  now: Date,
): Promise<Outcome<LateDayResponse>> => {
  if (!(await store.accountByPlayer(playerId))) return SIGNED_OUT_LATE();
  const day = await closedDay(store, date, now);
  if (!day) return NO_LATE_DAY();
  const ids = day.playable.map((p) => p.question.id);
  const [onTime, late] = await Promise.all([store.playerGuesses(playerId, ids), store.playerLateGuesses(playerId, ids)]);
  const answered = new Set([...onTime, ...late].map((g) => g.question_id));
  return ok({
    puzzle: puzzleNumber(day.date),
    date: day.date,
    questions: day.playable.map(({ question: q, stats }) => ({
      id: q.id,
      position: q.position,
      prompt: q.prompt,
      unit: q.unit,
      min: q.min_valid,
      max: q.max_valid,
      guessCount: stats.guess_count,
      answered: answered.has(q.id),
    })),
  });
};

/**
 * Play one question of a closed day late. Scored once against the day's final
 * median and stored apart from on-time guesses, so the day's crowd, scores,
 * ranks and streaks never change. Signed-in players only.
 */
export const submitLateGuess = async (
  store: Store,
  playerId: string,
  questionId: unknown,
  rawValue: unknown,
  now: Date,
): Promise<Outcome<RevealResponse>> => {
  if (!(await store.accountByPlayer(playerId))) return SIGNED_OUT_LATE();
  if (typeof questionId !== "string" || questionId.length === 0 || questionId.length > 64) return NOT_FOUND();
  const question = await store.question(questionId);
  // Today's and future questions look the same as missing ones.
  if (!question) return NOT_FOUND();
  const day = await closedDay(store, question.game_date, now);
  const entry = day?.playable.find((p) => p.question.id === question.id);
  if (!entry) return NOT_FOUND();

  const [onTime] = await store.playerGuesses(playerId, [question.id]);
  if (onTime) return err(409, "duplicate", "You've already grazed here.");
  const check = validateGuess(rawValue, question);
  if (!check.ok) return err(400, "invalid", check.error);

  const score = scoreGuess(check.value, entry.stats.median);
  const inserted = await store.insertLateGuess({
    player_id: playerId,
    question_id: question.id,
    game_date: question.game_date,
    value: check.value,
    score,
  });
  if (inserted === "duplicate") return err(409, "duplicate", "You've already grazed here.");
  const friends = await friendsOn(store, playerId, [question.id]);
  return ok(buildReveal(question, lateAsGuess(inserted), entry.stats, friends.get(question.id), true));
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
