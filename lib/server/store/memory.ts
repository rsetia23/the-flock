import "server-only";
import demoDays from "@/supabase/demo-questions.json";
import {
  LAUNCH_DATE,
  daysBetween,
  friendPair,
  playerDays,
  robustMedian,
  scoreGuess,
  type GameDate,
} from "@/lib/game";
import type { Account, DailyResult, DayStats, Guess, LateGuess, Question, QuestionStats, Store, Suggestion } from "./types";

/**
 * In-memory store for local development without Supabase. Data lives until the
 * dev server restarts. The given days repeat forever, and each day comes
 * with a fake crowd so the reveal and percentiles have something to show.
 */

export interface ScheduledQuestion {
  prompt: string;
  unit: string;
  actual_answer: number;
  /** The admin's guess at the crowd's median. Early scores start from it. */
  crowd_estimate?: number | null;
  min_valid: number;
  max_valid: number;
}

const FAKE_CROWD = 120;

const mulberry32 = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Normal(0,1) via Box-Muller. */
const gaussian = (rand: () => number) =>
  Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

interface MemoryState {
  questions: Map<string, Question>;
  seededDates: Set<GameDate>;
  guesses: Map<string, Guess>;
  questionStats: Map<string, QuestionStats>;
  dayStats: Map<GameDate, DayStats>;
  dailyResults: Map<string, DailyResult>;
  lateGuesses: LateGuess[];
  accounts: Map<string, Account>;
  /** "<smaller id>|<larger id>", like the friendships table. */
  friendships: Set<string>;
  suggestions: Suggestion[];
}

const globalState = globalThis as typeof globalThis & { __medianMemory?: MemoryState };

const state: MemoryState = (globalState.__medianMemory ??= {
  questions: new Map(),
  seededDates: new Set(),
  guesses: new Map(),
  questionStats: new Map(),
  dayStats: new Map(),
  dailyResults: new Map(),
  lateGuesses: [],
  accounts: new Map(),
  friendships: new Set(),
  suggestions: [],
});
// A dev server that kept its state across a reload of this file.
state.accounts ??= new Map();
state.friendships ??= new Set();
state.suggestions ??= [];
state.lateGuesses ??= [];

const resultKey = (playerId: string, date: GameDate) => `${playerId}|${date}`;
const pairKey = (a: string, b: string) => friendPair(a, b).join("|");

const seedDate = (days: ScheduledQuestion[][], date: GameDate, crowd: number) => {
  if (state.seededDates.has(date)) return;
  state.seededDates.add(date);

  const index = (((daysBetween(LAUNCH_DATE, date) % days.length) + days.length) % days.length);
  const questions = days[index].map(
    (q, i): Question => ({
      id: `mem-${date}-${i + 1}`,
      game_date: date,
      position: i + 1,
      voided: false,
      ...q,
      crowd_estimate: q.crowd_estimate ?? null,
    }),
  );

  // A fake crowd: log-normal guesses, centered somewhere near (but not on) the truth.
  const rand = mulberry32(hash(date));
  const guesses: Guess[] = [];
  for (const q of questions) {
    state.questions.set(q.id, q);
    const bias = Math.exp(gaussian(rand) * 0.5);
    const values: number[] = [];
    for (let p = 0; p < crowd; p++) {
      const spread = p % 25 === 0 ? 4 : 0.7; // a few trolls
      const raw = Math.round(q.actual_answer * bias * Math.exp(gaussian(rand) * spread));
      values.push(Math.min(q.max_valid, Math.max(q.min_valid, raw)));
    }
    if (values.length === 0) continue;
    const median = robustMedian(values);
    values.forEach((value, p) => {
      guesses.push({
        id: `mem-guess-${q.id}-${p}`,
        question_id: q.id,
        player_id: `crowd-${p}`,
        value,
        provisional_score: scoreGuess(value, median),
        final_score: null,
        created_at: new Date().toISOString(),
      });
    });
  }
  for (const g of guesses) state.guesses.set(g.id, g);

  const scored = guesses.map((g) => ({ ...g, score: g.provisional_score ?? 0 }));
  for (const day of playerDays(scored, new Set())) {
    state.dailyResults.set(resultKey(day.player_id, date), { ...day, game_date: date, locked: false });
  }
};

const dateFromQuestionId = (id: string): GameDate | null =>
  /^mem-(\d{4}-\d{2}-\d{2})-[1-5]$/.exec(id)?.[1] ?? null;

const guessesWhere = (pred: (g: Guess) => boolean) => [...state.guesses.values()].filter(pred);

/**
 * `days` defaults to the made-up demo questions, which are never scheduled. The
 * real schedule is not in the repo; see `localSchedule` in ./index.ts.
 * `crowd` is how many fake sheep each day starts with (0 to play as the first sheep).
 * Days are seeded once per process, so the first store to touch a date sets its crowd.
 */
export const createMemoryStore = (days: ScheduledQuestion[][] = demoDays, crowd = FAKE_CROWD): Store => ({
  async questionsForDate(date) {
    seedDate(days, date, crowd);
    return [...state.questions.values()]
      .filter((q) => q.game_date === date)
      .sort((a, b) => a.position - b.position);
  },

  async question(id) {
    const date = dateFromQuestionId(id);
    if (!date) return null;
    seedDate(days, date, crowd);
    return state.questions.get(id) ?? null;
  },

  async questionsForDates(dates) {
    // Read only: unlike questionsForDate this never seeds a new day.
    const wanted = new Set(dates);
    return [...state.questions.values()]
      .filter((q) => wanted.has(q.game_date))
      .sort((a, b) => a.game_date.localeCompare(b.game_date) || a.position - b.position);
  },

  async questionDates(from, to) {
    // Days repeat forever, but only days someone has visited have data.
    return [...state.seededDates].filter((d) => d >= from && d < to).sort();
  },

  async insertGuess(guess) {
    const dup = guessesWhere(
      (g) => g.player_id === guess.player_id && g.question_id === guess.question_id,
    );
    if (dup.length > 0) return "duplicate";
    const row: Guess = {
      ...guess,
      id: crypto.randomUUID(),
      provisional_score: null,
      final_score: null,
      created_at: new Date().toISOString(),
    };
    state.guesses.set(row.id, row);
    return row;
  },

  async setProvisionalScore(guessId, score) {
    const g = state.guesses.get(guessId);
    if (g) g.provisional_score = score;
  },

  async guessValues(questionId) {
    return guessesWhere((g) => g.question_id === questionId).map((g) => g.value);
  },

  async guessCounts(questionIds) {
    return Object.fromEntries(
      questionIds.map((id) => [id, guessesWhere((g) => g.question_id === id).length]),
    );
  },

  async guessesForQuestion(questionId) {
    return guessesWhere((g) => g.question_id === questionId).map((g) => ({ ...g }));
  },

  async playerGuesses(playerId, questionIds) {
    const ids = new Set(questionIds);
    return guessesWhere((g) => g.player_id === playerId && ids.has(g.question_id)).map((g) => ({ ...g }));
  },

  async saveFinalScores(guesses) {
    for (const g of guesses) state.guesses.set(g.id, { ...g });
  },

  async questionStats(questionId) {
    const s = state.questionStats.get(questionId);
    return s ? { ...s } : null; // copies, like a real database read
  },

  async saveQuestionStats(stats) {
    state.questionStats.set(stats.question_id, stats);
  },

  async dayStats(date) {
    const s = state.dayStats.get(date);
    return s ? { ...s } : null;
  },

  async saveDayStats(stats) {
    state.dayStats.set(stats.game_date, stats);
  },

  async dayStatsFor(dates) {
    return dates.flatMap((d) => {
      const s = state.dayStats.get(d);
      return s ? [{ ...s }] : [];
    });
  },

  async claimQuestionStatsRefresh(questionId, seenUpdatedAt, now) {
    const s = state.questionStats.get(questionId);
    if (!s || s.updated_at !== seenUpdatedAt) return false;
    s.updated_at = now.toISOString();
    return true;
  },

  async claimDayStatsRefresh(date, seenUpdatedAt, now) {
    const s = state.dayStats.get(date);
    if (!s || s.updated_at !== seenUpdatedAt) return false;
    s.updated_at = now.toISOString();
    return true;
  },

  async upsertDailyResults(rows) {
    for (const r of rows) state.dailyResults.set(resultKey(r.player_id, r.game_date), { ...r });
  },

  async dailyTotals(date, minAnswered) {
    return [...state.dailyResults.values()]
      .filter((r) => r.game_date === date && r.answered >= minAnswered)
      .map((r) => r.total);
  },

  async playerDailyResults(playerId) {
    return [...state.dailyResults.values()].filter((r) => r.player_id === playerId);
  },

  async insertLateGuess(guess) {
    if (state.lateGuesses.some((g) => g.player_id === guess.player_id && g.question_id === guess.question_id)) {
      return "duplicate";
    }
    const row: LateGuess = { ...guess, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    state.lateGuesses.push(row);
    return { ...row };
  },

  async playerLateGuesses(playerId, questionIds) {
    const ids = new Set(questionIds);
    return state.lateGuesses.filter((g) => g.player_id === playerId && ids.has(g.question_id)).map((g) => ({ ...g }));
  },

  async allPlayerLateGuesses(playerId) {
    return state.lateGuesses.filter((g) => g.player_id === playerId).map((g) => ({ ...g }));
  },

  async accountByAuthUser(authUserId) {
    const a = [...state.accounts.values()].find((x) => x.auth_user_id === authUserId);
    return a ? { ...a } : null;
  },

  async accountByPlayer(playerId) {
    const a = [...state.accounts.values()].find((x) => x.player_id === playerId);
    return a ? { ...a } : null;
  },

  async createAccount({ auth_user_id, player_id }) {
    const taken = [...state.accounts.values()].some((x) => x.auth_user_id === auth_user_id || x.player_id === player_id);
    if (taken) return "taken";
    const row: Account = { id: crypto.randomUUID(), auth_user_id, player_id, display_name: null, invite_code: null, created_at: new Date().toISOString() };
    state.accounts.set(row.id, row);
    return { ...row };
  },

  async deleteAccount(id) {
    state.accounts.delete(id);
    // Like the database's on delete cascade.
    for (const key of state.friendships) if (key.split("|").includes(id)) state.friendships.delete(key);
  },

  async accountsByIds(ids) {
    return ids.flatMap((id) => {
      const a = state.accounts.get(id);
      return a ? [{ ...a }] : [];
    });
  },

  async accountByInviteCode(code) {
    const a = [...state.accounts.values()].find((x) => x.invite_code === code);
    return a ? { ...a } : null;
  },

  async setDisplayName(accountId, name) {
    const a = state.accounts.get(accountId);
    if (a) a.display_name = name;
  },

  async setInviteCode(accountId, code, previous) {
    const a = state.accounts.get(accountId);
    if (!a || a.invite_code !== previous) return false;
    if ([...state.accounts.values()].some((x) => x.invite_code === code)) return false;
    a.invite_code = code;
    return true;
  },

  async friendIds(accountId) {
    return [...state.friendships].flatMap((key) => {
      const [a, b] = key.split("|");
      return a === accountId ? [b] : b === accountId ? [a] : [];
    });
  },

  async addFriendship(a, b) {
    if (a === b) throw new Error("addFriendship: an account can't befriend itself");
    if (!state.accounts.has(a) || !state.accounts.has(b)) throw new Error("addFriendship: no such account");
    state.friendships.add(pairKey(a, b));
  },

  async removeFriendship(a, b) {
    state.friendships.delete(pairKey(a, b));
  },

  async guessesForPlayers(playerIds, questionIds) {
    const players = new Set(playerIds);
    const questions = new Set(questionIds);
    return guessesWhere((g) => players.has(g.player_id) && questions.has(g.question_id)).map((g) => ({ ...g }));
  },

  async insertSuggestion({ player_id, text, created_at }) {
    const row: Suggestion = { id: crypto.randomUUID(), player_id, text, created_at };
    state.suggestions.push(row);
    return { ...row };
  },

  async suggestionCountSince(playerId, since) {
    return state.suggestions.filter((x) => x.player_id === playerId && new Date(x.created_at) >= since).length;
  },

  async recentSuggestions(limit) {
    return [...state.suggestions]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map((x) => ({ ...x }));
  },

  // Same rules as the merge_player_days database function, all or nothing.
  async mergePlayerDays(fromPlayer, toPlayer, { move, swap }) {
    if (fromPlayer === toPlayer) return;
    const moveDays = new Set(move);
    const swapDays = new Set(swap);
    const dayOf = (g: Guess) => state.questions.get(g.question_id)?.game_date ?? "";
    const guesses = [...state.guesses.values()];
    // A move onto a question the account already answered would break one-guess-per-question.
    const answered = new Set(guesses.filter((g) => g.player_id === toPlayer).map((g) => g.question_id));
    if (guesses.some((g) => g.player_id === fromPlayer && moveDays.has(dayOf(g)) && answered.has(g.question_id))) {
      throw new Error("mergePlayerDays: the account already answered a question on a day being moved");
    }
    for (const g of guesses) {
      const day = dayOf(g);
      if (g.player_id === fromPlayer && (moveDays.has(day) || swapDays.has(day))) g.player_id = toPlayer;
      else if (g.player_id === toPlayer && swapDays.has(day)) g.player_id = fromPlayer;
    }
    const rows = [...state.dailyResults.values()];
    for (const r of rows) {
      const from = r.player_id === fromPlayer && (moveDays.has(r.game_date) || swapDays.has(r.game_date));
      const to = r.player_id === toPlayer && swapDays.has(r.game_date);
      if (!from && !to) continue;
      state.dailyResults.delete(resultKey(r.player_id, r.game_date));
      r.player_id = from ? toPlayer : fromPlayer;
    }
    for (const r of rows) state.dailyResults.set(resultKey(r.player_id, r.game_date), r);
  },
});
