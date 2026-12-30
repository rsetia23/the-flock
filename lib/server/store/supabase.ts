import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { friendPair } from "@/lib/game";
import type {
  Account,
  DailyResult,
  DayStats,
  Guess,
  LateGuess,
  NewGuess,
  NewLateGuess,
  Question,
  QuestionStats,
  Store,
  Suggestion,
} from "./types";

/** supabase-js needs plain object types (interfaces aren't index-signature compatible). */
type Plain<T> = { [K in keyof T]: T[K] };

type Table<Row, Insert> = {
  Row: Plain<Row>;
  Insert: Plain<Insert>;
  Update: Plain<Partial<Insert>>;
  Relationships: [];
};

type Database = {
  public: {
    Tables: {
      questions: Table<Question, Omit<Question, "id" | "voided"> & { id?: string; voided?: boolean }>;
      guesses: Table<
        Guess,
        NewGuess & Partial<Pick<Guess, "id" | "provisional_score" | "final_score" | "created_at">>
      >;
      daily_results: Table<DailyResult, DailyResult>;
      late_guesses: Table<LateGuess, NewLateGuess & Partial<Pick<LateGuess, "id" | "created_at">>>;
      median_cache: Table<QuestionStats, QuestionStats>;
      day_cache: Table<DayStats, DayStats>;
      accounts: Table<Account, Pick<Account, "auth_user_id" | "player_id"> & Partial<Account>>;
      suggestions: Table<Suggestion, Pick<Suggestion, "player_id" | "text"> & Partial<Suggestion>>;
      friendships: Table<Friendship, Pick<Friendship, "account_a" | "account_b"> & Partial<Friendship>>;
    };
    Views: Record<never, never>;
    Functions: {
      merge_player_days: {
        Args: { from_player: string; to_player: string; move_dates: string[]; swap_dates: string[] };
        Returns: undefined;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

type Client = SupabaseClient<Database>;

interface Friendship {
  account_a: string;
  account_b: string;
  created_at: string;
}

/** PostgREST caps responses at 1000 rows by default. */
const PAGE = 1000;
const UNIQUE_VIOLATION = "23505";
/** Dates per `.in()` filter: keeps the request URL short. 5 questions a day stays under PAGE. */
const DATE_BATCH = 100;

const fail = (what: string, error: { message: string }): never => {
  throw new Error(`Supabase ${what}: ${error.message}`);
};

/** Fetch every row of a query by paging with .range(). */
const fetchAll = async <T>(
  what: string,
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> => {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) fail(what, error);
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < PAGE) return rows;
  }
};

const chunks = <T>(items: readonly T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

export const createSupabaseStore = (url: string, serviceRoleKey: string): Store => {
  const db: Client = createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async questionsForDate(date) {
      const { data, error } = await db
        .from("questions")
        .select("*")
        .eq("game_date", date)
        .order("position");
      if (error) fail("questionsForDate", error);
      return data ?? [];
    },

    async question(id) {
      const { data, error } = await db.from("questions").select("*").eq("id", id).maybeSingle();
      if (error) {
        // A malformed uuid is just "not found".
        if (error.code === "22P02") return null;
        fail("question", error);
      }
      return data;
    },

    async questionsForDates(dates) {
      const rows: Question[] = [];
      for (const batch of chunks([...new Set(dates)], DATE_BATCH)) {
        const { data, error } = await db.from("questions").select("*").in("game_date", batch);
        if (error) fail("questionsForDates", error);
        rows.push(...(data ?? []));
      }
      return rows.sort((a, b) => a.game_date.localeCompare(b.game_date) || a.position - b.position);
    },

    async questionDates(from, to) {
      const { data, error } = await db
        .from("questions")
        .select("game_date")
        .gte("game_date", from)
        .lt("game_date", to);
      if (error) fail("questionDates", error);
      return [...new Set((data ?? []).map((r) => r.game_date))].sort();
    },

    async insertGuess(guess) {
      const { data, error } = await db.from("guesses").insert(guess).select("*").single();
      if (error) {
        if (error.code === UNIQUE_VIOLATION) return "duplicate";
        fail("insertGuess", error);
      }
      if (!data) throw new Error("Supabase insertGuess returned no row");
      return data;
    },

    async setProvisionalScore(guessId, score) {
      const { error } = await db.from("guesses").update({ provisional_score: score }).eq("id", guessId);
      if (error) fail("setProvisionalScore", error);
    },

    async guessValues(questionId) {
      const rows = await fetchAll("guessValues", (from, to) =>
        db.from("guesses").select("value").eq("question_id", questionId).order("id").range(from, to),
      );
      return rows.map((r) => r.value);
    },

    async guessCounts(questionIds) {
      const entries = await Promise.all(
        questionIds.map(async (id) => {
          const { count, error } = await db
            .from("guesses")
            .select("id", { count: "exact", head: true })
            .eq("question_id", id);
          if (error) fail("guessCounts", error);
          return [id, count ?? 0] as const;
        }),
      );
      return Object.fromEntries(entries);
    },

    async guessesForQuestion(questionId) {
      return fetchAll("guessesForQuestion", (from, to) =>
        db.from("guesses").select("*").eq("question_id", questionId).order("id").range(from, to),
      );
    },

    async playerGuesses(playerId, questionIds) {
      if (questionIds.length === 0) return [];
      const { data, error } = await db
        .from("guesses")
        .select("*")
        .eq("player_id", playerId)
        .in("question_id", [...questionIds]);
      if (error) fail("playerGuesses", error);
      return data ?? [];
    },

    async saveFinalScores(guesses) {
      for (const batch of chunks(guesses, 500)) {
        const { error } = await db.from("guesses").upsert([...batch], { onConflict: "id" });
        if (error) fail("saveFinalScores", error);
      }
    },

    async questionStats(questionId) {
      const { data, error } = await db
        .from("median_cache")
        .select("*")
        .eq("question_id", questionId)
        .maybeSingle();
      if (error) fail("questionStats", error);
      return data;
    },

    async saveQuestionStats(stats) {
      const { error } = await db.from("median_cache").upsert(stats, { onConflict: "question_id" });
      if (error) fail("saveQuestionStats", error);
    },

    async dayStats(date) {
      const { data, error } = await db.from("day_cache").select("*").eq("game_date", date).maybeSingle();
      if (error) fail("dayStats", error);
      return data;
    },

    async dayStatsFor(dates) {
      const rows: DayStats[] = [];
      for (const batch of chunks([...new Set(dates)], DATE_BATCH)) {
        const { data, error } = await db.from("day_cache").select("*").in("game_date", batch);
        if (error) fail("dayStatsFor", error);
        rows.push(...(data ?? []));
      }
      return rows;
    },

    async saveDayStats(stats) {
      const { error } = await db.from("day_cache").upsert(stats, { onConflict: "game_date" });
      if (error) fail("saveDayStats", error);
    },

    async claimQuestionStatsRefresh(questionId, seenUpdatedAt, now) {
      const { data, error } = await db
        .from("median_cache")
        .update({ updated_at: now.toISOString() })
        .eq("question_id", questionId)
        .eq("updated_at", seenUpdatedAt)
        .select("question_id");
      if (error) fail("claimQuestionStatsRefresh", error);
      return (data ?? []).length > 0;
    },

    async claimDayStatsRefresh(date, seenUpdatedAt, now) {
      const { data, error } = await db
        .from("day_cache")
        .update({ updated_at: now.toISOString() })
        .eq("game_date", date)
        .eq("updated_at", seenUpdatedAt)
        .select("game_date");
      if (error) fail("claimDayStatsRefresh", error);
      return (data ?? []).length > 0;
    },

    async upsertDailyResults(rows) {
      for (const batch of chunks(rows, 500)) {
        const { error } = await db
          .from("daily_results")
          .upsert([...batch], { onConflict: "player_id,game_date" });
        if (error) fail("upsertDailyResults", error);
      }
    },

    async dailyTotals(date, minAnswered) {
      const rows = await fetchAll("dailyTotals", (from, to) =>
        db
          .from("daily_results")
          .select("total")
          .eq("game_date", date)
          .gte("answered", minAnswered)
          .order("player_id")
          .range(from, to),
      );
      return rows.map((r) => r.total);
    },

    async insertLateGuess(guess) {
      const { data, error } = await db.from("late_guesses").insert(guess).select("*").single();
      if (error) {
        if (error.code === UNIQUE_VIOLATION) return "duplicate";
        fail("insertLateGuess", error);
      }
      if (!data) throw new Error("Supabase insertLateGuess returned no row");
      return data;
    },

    async playerLateGuesses(playerId, questionIds) {
      if (questionIds.length === 0) return [];
      const { data, error } = await db
        .from("late_guesses")
        .select("*")
        .eq("player_id", playerId)
        .in("question_id", [...questionIds]);
      if (error) fail("playerLateGuesses", error);
      return data ?? [];
    },

    async allPlayerLateGuesses(playerId) {
      return fetchAll("allPlayerLateGuesses", (from, to) =>
        db.from("late_guesses").select("*").eq("player_id", playerId).order("id").range(from, to),
      );
    },

    async accountByAuthUser(authUserId) {
      const { data, error } = await db.from("accounts").select("*").eq("auth_user_id", authUserId).maybeSingle();
      if (error) fail("accountByAuthUser", error);
      return data;
    },

    async accountByPlayer(playerId) {
      const { data, error } = await db.from("accounts").select("*").eq("player_id", playerId).maybeSingle();
      if (error) fail("accountByPlayer", error);
      return data;
    },

    async createAccount(account) {
      const { data, error } = await db.from("accounts").insert(account).select("*").single();
      if (error?.code === UNIQUE_VIOLATION) return "taken";
      if (error) fail("createAccount", error);
      return data as Account;
    },

    async deleteAccount(id) {
      const { error } = await db.from("accounts").delete().eq("id", id);
      if (error) fail("deleteAccount", error);
    },

    async accountsByIds(ids) {
      const rows: Account[] = [];
      for (const batch of chunks([...new Set(ids)], DATE_BATCH)) {
        const { data, error } = await db.from("accounts").select("*").in("id", batch);
        if (error) fail("accountsByIds", error);
        rows.push(...(data ?? []));
      }
      return rows;
    },

    async accountByInviteCode(code) {
      const { data, error } = await db.from("accounts").select("*").eq("invite_code", code).maybeSingle();
      if (error) fail("accountByInviteCode", error);
      return data;
    },

    async setDisplayName(accountId, name) {
      const { error } = await db.from("accounts").update({ display_name: name }).eq("id", accountId);
      if (error) fail("setDisplayName", error);
    },

    async setInviteCode(accountId, code, previous) {
      const update = db.from("accounts").update({ invite_code: code }).eq("id", accountId);
      const { data, error } = await (previous === null ? update.is("invite_code", null) : update.eq("invite_code", previous)).select("id");
      if (error?.code === UNIQUE_VIOLATION) return false;
      if (error) fail("setInviteCode", error);
      return (data ?? []).length > 0;
    },

    async friendIds(accountId) {
      // Ids come from our own database, so they're safe inside the filter string.
      const { data, error } = await db
        .from("friendships")
        .select("account_a, account_b")
        .or(`account_a.eq.${accountId},account_b.eq.${accountId}`)
        .limit(PAGE);
      if (error) fail("friendIds", error);
      return (data ?? []).map((r) => (r.account_a === accountId ? r.account_b : r.account_a));
    },

    async addFriendship(a, b) {
      const [account_a, account_b] = friendPair(a, b);
      const { error } = await db
        .from("friendships")
        .upsert({ account_a, account_b }, { onConflict: "account_a,account_b", ignoreDuplicates: true });
      if (error) fail("addFriendship", error);
    },

    async removeFriendship(a, b) {
      const [account_a, account_b] = friendPair(a, b);
      const { error } = await db.from("friendships").delete().eq("account_a", account_a).eq("account_b", account_b);
      if (error) fail("removeFriendship", error);
    },

    async guessesForPlayers(playerIds, questionIds) {
      if (playerIds.length === 0 || questionIds.length === 0) return [];
      return fetchAll("guessesForPlayers", (from, to) =>
        db
          .from("guesses")
          .select("*")
          .in("player_id", [...playerIds])
          .in("question_id", [...questionIds])
          .order("id")
          .range(from, to),
      );
    },

    async insertSuggestion(suggestion) {
      const { data, error } = await db.from("suggestions").insert(suggestion).select("*").single();
      if (error) fail("insertSuggestion", error);
      return data as Suggestion;
    },

    async suggestionCountSince(playerId, since) {
      const { count, error } = await db
        .from("suggestions")
        .select("id", { count: "exact", head: true })
        .eq("player_id", playerId)
        .gte("created_at", since.toISOString());
      if (error) fail("suggestionCountSince", error);
      return count ?? 0;
    },

    async recentSuggestions(limit) {
      const { data, error } = await db
        .from("suggestions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) fail("recentSuggestions", error);
      return data ?? [];
    },

    async mergePlayerDays(fromPlayer, toPlayer, plan) {
      const { error } = await db.rpc("merge_player_days", {
        from_player: fromPlayer,
        to_player: toPlayer,
        move_dates: plan.move,
        swap_dates: plan.swap,
      });
      if (error) fail("mergePlayerDays", error);
    },

    async playerDailyResults(playerId) {
      const { data, error } = await db
        .from("daily_results")
        .select("*")
        .eq("player_id", playerId)
        .order("game_date", { ascending: false })
        .limit(1000);
      if (error) fail("playerDailyResults", error);
      return data ?? [];
    },
  };
};
