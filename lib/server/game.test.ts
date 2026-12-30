import { describe, expect, it, vi } from "vitest";
import { HILL_BUCKETS, addDays, scoreGuess, startOfGameDate } from "@/lib/game";
import {
  describeFinalize,
  finalizePastDays,
  getHistory,
  getLateDay,
  getPastDay,
  getResults,
  getReveal,
  getStreak,
  getToday,
  submitGuess,
  submitLateGuess,
} from "./game";
import { createMemoryStore } from "./store/memory";

// The memory store seeds each date with a fake crowd of 120 sheep.
const store = createMemoryStore();
const at = (date: string, hours: number) => new Date(startOfGameDate(date).getTime() + hours * 3_600_000);

const playDay = async (player: string, date: string, value = 500) => {
  const now = at(date, 12);
  const today = await getToday(store, player, now, "https://x");
  for (const q of today.questions) {
    const res = await submitGuess(store, player, q.id, value, now);
    expect(res.ok).toBe(true);
  }
  return today;
};

describe("today", () => {
  it("never sends answers or crowd stats", async () => {
    const today = await getToday(store, "p-today", at("2027-01-10", 9), "https://x");
    expect(today.questions).toHaveLength(5);
    for (const q of today.questions) {
      expect(Object.keys(q).sort()).toEqual(["answered", "guessCount", "id", "max", "min", "position", "prompt", "unit"]);
    }
  });
});

describe("guessing", () => {
  it("closes a pasture once its day is over", async () => {
    const yesterday = await getToday(store, "p-late", at("2027-01-11", 12), "https://x");
    const res = await submitGuess(store, "p-late", yesterday.questions[0].id, 100, at("2027-01-12", 0.01));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(410);
  });

  it("hides tomorrow's questions", async () => {
    const tomorrow = await getToday(store, "p-early", at("2027-01-13", 12), "https://x");
    const res = await submitGuess(store, "p-early", tomorrow.questions[0].id, 100, at("2027-01-12", 23));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(404);
  });
});

describe("end of day", () => {
  it("locks scores against the final median, once", async () => {
    const date = "2027-02-01";
    const today = await playDay("p-final", date, 800);
    // Late sheep shift the crowd after p-final answered.
    for (let i = 0; i < 60; i++) {
      for (const q of today.questions) await submitGuess(store, `late-${i}`, q.id, 1_000_000, at(date, 20));
    }

    const before = await getResults(store, "p-final", at(date, 21), "https://x");
    expect(before.ok && before.data.locked).toBe(false);

    const runs = await finalizePastDays(store, at("2027-02-02", 0.1));
    expect(runs.map((r) => r.date)).toContain(date);
    const run = runs.find((r) => r.date === date);
    if (!run) throw new Error("day not finalized");
    expect(run.finished).toBeGreaterThan(0);
    expect(run.bestTotal).toBeLessThanOrEqual(500);
    expect(describeFinalize(run)).toBe(
      `[flock] finalized ${date}: 5 questions, ${run.guesses} guesses, ${run.players} players, ${run.finished} finished, best total ${run.bestTotal}`,
    );
    expect(await finalizePastDays(store, at("2027-02-02", 1))).toEqual([]); // idempotent

    const reveal = await getReveal(store, "p-final", today.questions[0].id, at("2027-02-02", 9));
    expect(reveal.ok).toBe(true);
    if (!reveal.ok) return;
    expect(reveal.data.provisional).toBe(false);

    const guesses = await store.playerGuesses("p-final", today.questions.map((q) => q.id));
    expect(guesses.every((g) => g.final_score !== null)).toBe(true);
    const history = await store.playerDailyResults("p-final");
    const day = history.find((r) => r.game_date === date);
    expect(day?.locked).toBe(true);
    expect(day?.total).toBe(guesses.reduce((s, g) => s + (g.final_score ?? 0), 0));
    expect((await store.dayStats(date))?.final).toBe(true);
  });
});

describe("yesterday's final", () => {
  it("shows the locked result only after the day is finalized", async () => {
    const date = "2027-09-01";
    const next = "2027-09-02";
    await playDay("p-recap", date);

    // Before the end-of-day job runs: nothing yet.
    expect((await getToday(store, "p-recap", at(next, 0.02), "https://x")).yesterday).toBeNull();

    await finalizePastDays(store, at(next, 0.1));
    const { yesterday } = await getToday(store, "p-recap", at(next, 9), "https://x");
    expect(yesterday).not.toBeNull();
    if (!yesterday) return;
    const day = (await store.playerDailyResults("p-recap")).find((r) => r.game_date === date);
    expect(yesterday.date).toBe(date);
    expect(yesterday.total).toBe(day?.total);
    expect(yesterday.maxTotal).toBe(500);
    expect(yesterday.players).toBeGreaterThanOrEqual(20);
    expect(yesterday.topPercent).toBeGreaterThanOrEqual(1);
    // Totals and rank only: no answers or crowd stats.
    expect(Object.keys(yesterday).sort()).toEqual(["date", "maxTotal", "players", "puzzle", "shareText", "topPercent", "total"]);
    const lines = yesterday.shareText.split("\n");
    expect(lines[0]).toBe(`The Flock #${yesterday.puzzle} · final ${yesterday.total}/500`);
    expect([...lines[1]]).toHaveLength(5);
    expect(yesterday.shareText.endsWith("https://x")).toBe(true);

    // Only for the day right before today.
    expect((await getToday(store, "p-recap", at("2027-09-03", 9), "https://x")).yesterday).toBeNull();
  });

  it("never stops today's game from loading", async () => {
    const broken = {
      ...store,
      playerDailyResults: async () => {
        throw new Error("database hiccup");
      },
    };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const today = await getToday(broken, "p-hiccup", at("2027-09-02", 9), "https://x");
    expect(today.questions).toHaveLength(5);
    expect(today.yesterday).toBeNull();
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });

  it("is null for a player who skipped or didn't finish yesterday", async () => {
    const date = "2027-10-10";
    const today = await getToday(store, "p-half", at(date, 9), "https://x");
    await submitGuess(store, "p-half", today.questions[0].id, 500, at(date, 9));
    await finalizePastDays(store, at("2027-10-11", 0.1));
    expect((await getToday(store, "p-half", at("2027-10-11", 9), "https://x")).yesterday).toBeNull();
    expect((await getToday(store, "p-never", at("2027-10-11", 9), "https://x")).yesterday).toBeNull();
  });
});

describe("share text", () => {
  it("brags about rank and streak and teases a question, never an answer", async () => {
    await playDay("p-share", "2027-11-01");
    await playDay("p-share", "2027-11-02");
    const res = await getResults(store, "p-share", at("2027-11-02", 14), "https://x");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const text = res.data.shareText;
    const top = res.data.topPercent;
    expect(top).not.toBeNull();
    // Rank only when it's a brag (top half); the streak always.
    expect(text.split("\n")[2]).toBe(top !== null && top <= 50 ? `Top ${top}% today · 🧶 2-day streak` : "🧶 2-day streak");
    expect(res.data.questions.some((q) => text.includes(q.prompt))).toBe(true);
    // Exactly: title, tiles, brag line, blank, teaser, link. Nothing else (no answers).
    expect(text.split("\n")).toHaveLength(6);
    expect(text.endsWith("\nhttps://x")).toBe(true);
  });
});

describe("a small flock", () => {
  // No fake crowd: these players are the first sheep of the day.
  const empty = createMemoryStore(undefined, 0);
  const date = "2027-12-01";
  const play = async (player: string, value: number, hours = 9) => {
    const today = await getToday(empty, player, at(date, hours), "https://x");
    const reveals = [];
    for (const q of today.questions) {
      const res = await submitGuess(empty, player, q.id, value, at(date, hours));
      if (!res.ok) throw new Error(res.error.error);
      reveals.push(res.data);
    }
    return reveals;
  };

  it("scores the first sheep against the admin's crowd estimate, not the answer or a free 100", async () => {
    const reveals = await play("first", 1000);
    for (const r of reveals) {
      const row = await empty.question(r.questionId);
      const estimate = row?.crowd_estimate ?? 0;
      expect(r.median).toBeCloseTo(estimate);
      expect(r.score).toBe(scoreGuess(1000, estimate));
    }
    // The giraffe question: the flock is expected to guess far above the real 7.
    expect(reveals[1].median).not.toBeCloseTo(reveals[1].actual);
    const [first] = reveals;
    expect(first.score).toBeLessThan(100);
    expect(first.early).toBe(true);
    expect(first.provisional).toBe(true);
    expect(first.percentile).toBeNull();

    const res = await getResults(empty, "first", at(date, 10), "https://x");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.early).toBe(true);
    expect(res.data.total).toBe(res.data.questions.reduce((sum, q) => sum + q.score, 0));
    expect(res.data.shareText.split("\n")[0]).toBe(`The Flock #${res.data.puzzle} · ${res.data.total}/500`);
    expect(res.data.topPercent).toBeNull();
  });

  it("hands over to the real flock by 15 sheep, live and final", async () => {
    for (let i = 1; i < 14; i++) await play(`sheep-${i}`, 10);
    const [last] = await play("fifteenth", 10, 11);
    expect(last.median).toBeCloseTo(10); // the estimate no longer counts
    expect(last.score).toBe(100);

    // The first sheep's 1000 is now far from the flock.
    const res = await getResults(empty, "first", at(date, 12), "https://x");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.total).toBe(0);
    expect(res.data.overallTier).toBe("lost");

    await finalizePastDays(empty, at(addDays(date, 1), 0.1));
    const reveal = await getReveal(empty, "fifteenth", last.questionId, at(addDays(date, 1), 1));
    expect(reveal.ok && reveal.data.score).toBe(100);
    expect(reveal.ok && reveal.data.provisional).toBe(false);
  });

  it("never sends the crowd estimate to players", async () => {
    const res = await getReveal(empty, "first", (await getToday(empty, "first", at(date, 12), "https://x")).questions[0].id, at(date, 12));
    expect(res.ok && Object.keys(res.data)).not.toContain("crowd_estimate");
  });

  it("falls back to the real guesses alone when a question has no estimate", async () => {
    const fresh = createMemoryStore(undefined, 0);
    const day = "2027-12-02";
    const [q] = (await getToday(fresh, "no-est", at(day, 9), "https://x")).questions;
    const row = await fresh.question(q.id);
    if (!row) throw new Error("missing question");
    row.crowd_estimate = null; // memory store hands back its own row

    const res = await submitGuess(fresh, "no-est", q.id, 321, at(day, 9));
    expect(res.ok && res.data.median).toBeCloseTo(321);

    // A row from a database without the column yet: the field is missing entirely.
    const [, q2] = (await getToday(fresh, "no-col", at(day, 9), "https://x")).questions;
    const row2 = await fresh.question(q2.id);
    if (!row2) throw new Error("missing question");
    delete (row2 as Partial<typeof row2>).crowd_estimate;
    const res2 = await submitGuess(fresh, "no-col", q2.id, 321, at(day, 9));
    expect(res2.ok && res2.data.median).toBeCloseTo(321);
  });
});

describe("voided questions", () => {
  it("are left out of the total and the max", async () => {
    const date = "2027-03-01";
    const today = await getToday(store, "p-void", at(date, 8), "https://x");
    const q = await store.question(today.questions[2].id);
    if (!q) throw new Error("missing question");
    q.voided = true; // memory store hands back its own row

    await playDay("p-void", date);
    const res = await getResults(store, "p-void", at(date, 13), "https://x");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.maxTotal).toBe(400);
    const counted = res.data.questions.filter((r) => !r.voided).reduce((s, r) => s + r.score, 0);
    expect(res.data.total).toBe(counted);
    expect(res.data.shareText.split("\n")[0]).toBe(`The Flock #${res.data.puzzle} · ${counted}/400`);
    expect([...res.data.shareText.split("\n")[1]][2]).toBe("➖");
  });
});

describe("streaks", () => {
  it("count consecutive finished days", async () => {
    await playDay("p-streak", "2027-04-01");
    await playDay("p-streak", "2027-04-02");
    await playDay("p-streak", "2027-04-03");
    const res = await getResults(store, "p-streak", at("2027-04-03", 14), "https://x");
    expect(res.ok && res.data.streak).toBe(3);
  });

  it("match the results screen for the move banner, and stay alive until today ends", async () => {
    await playDay("p-banner", "2027-04-10");
    await playDay("p-banner", "2027-04-11");
    expect(await getStreak(store, "p-banner", at("2027-04-11", 20))).toBe(2);
    expect(await getStreak(store, "p-banner", at("2027-04-12", 9))).toBe(2); // today not played yet
    expect(await getStreak(store, "p-banner", at("2027-04-13", 9))).toBe(0); // missed a day
    expect(await getStreak(store, "p-nobody", at("2027-04-13", 9))).toBe(0);
  });
});

describe("score hill", () => {
  it("comes with the rank, built from the day's finished sheep", async () => {
    await playDay("p-hill", "2027-06-01");
    const res = await getResults(store, "p-hill", at("2027-06-01", 14), "https://x");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.topPercent).not.toBeNull();
    expect(res.data.hill?.heights).toHaveLength(HILL_BUCKETS);
    expect(Math.max(...(res.data.hill?.heights ?? []))).toBe(1);
    expect(res.data.hill?.players).toBeGreaterThan(1);
  });

  it("stays hidden with the rank while the flock is small", async () => {
    // Too few sheep for ranks.
    const small = createMemoryStore(undefined, 0);
    const date = "2027-12-05";
    for (let i = 0; i < 12; i++) {
      const today = await getToday(small, `hill-${i}`, at(date, 9), "https://x");
      for (const q of today.questions) await submitGuess(small, `hill-${i}`, q.id, 100 + i, at(date, 9));
    }
    const res = await getResults(small, "hill-0", at(date, 14), "https://x");
    expect(res.ok && res.data.total).not.toBeNull();
    expect(res.ok && res.data.topPercent).toBeNull();
    expect(res.ok && res.data.hill).toBeNull();
  });
});

describe("stale stats under load", () => {
  it("lets exactly one request claim a refresh", async () => {
    const today = await getToday(store, "p-claim", at("2027-05-01", 9), "https://x");
    await submitGuess(store, "p-claim", today.questions[0].id, 500, at("2027-05-01", 9));
    const cached = await store.questionStats(today.questions[0].id);
    if (!cached) throw new Error("no stats");
    const later = at("2027-05-01", 10);
    const claims = await Promise.all(
      Array.from({ length: 5 }, () => store.claimQuestionStatsRefresh(cached.question_id, cached.updated_at, later)),
    );
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it("recomputes once when many requests hit a stale cache together", async () => {
    const date = "2027-05-02";
    const today = await getToday(store, "p-burst-0", at(date, 9), "https://x");
    const qid = today.questions[0].id;
    for (let i = 0; i < 6; i++) await submitGuess(store, `p-burst-${i}`, qid, 400 + i, at(date, 9));

    let reads = 0;
    const counting: typeof store = {
      ...store,
      guessValues: (id) => {
        reads += 1;
        return store.guessValues(id);
      },
    };
    const stale = at(date, 10); // well past the 30s cache
    const reveals = await Promise.all(
      Array.from({ length: 6 }, (_, i) => getReveal(counting, `p-burst-${i}`, qid, stale)),
    );
    expect(reveals.every((r) => r.ok)).toBe(true);
    expect(reads).toBe(1);
  });
});

describe("history", () => {
  // Shared store: these dates are used by no other test.
  const finalize = (date: string) => finalizePastDays(store, at(addDays(date, 1), 0.1));

  it("lists only locked past days, newest first, with totals and rank but no questions", async () => {
    for (const date of ["2028-01-01", "2028-01-02", "2028-01-03"]) {
      await playDay("p-hist", date);
      await finalize(date);
    }
    await playDay("p-hist", "2028-01-04"); // today: not in the history yet

    const history = await getHistory(store, "p-hist", at("2028-01-04", 15));
    expect(history.today).toBe("2028-01-04");
    expect(history.days.map((d) => d.date)).toEqual(["2028-01-03", "2028-01-02", "2028-01-01"]);
    const results = await store.playerDailyResults("p-hist");
    for (const day of history.days) {
      expect(Object.keys(day).sort()).toEqual(["answered", "complete", "date", "late", "maxTotal", "puzzle", "tier", "topPercent", "total", "wouldHavePlaced"]);
      expect(day.total).toBe(results.find((r) => r.game_date === day.date)?.total);
      expect(day.maxTotal).toBe(500);
      expect(day.complete).toBe(true);
      expect(day.tier).not.toBeNull();
      expect(day.topPercent).toBeGreaterThanOrEqual(1);
    }
    expect(history.played).toBe(3);
    expect(history.streak).toBe(4);
    expect(history.longestStreak).toBe(4);
    const totals = history.days.map((d) => d.total);
    expect(history.average).toBe(Math.round(totals.reduce((a, b) => a + b, 0) / 3));
    expect(history.best?.total).toBe(Math.max(...totals));
  });

  it("waits for the end-of-day job before showing a day", async () => {
    await playDay("p-hist-wait", "2028-02-01");
    expect((await getHistory(store, "p-hist-wait", at("2028-02-02", 0.02))).days).toEqual([]);
    await finalize("2028-02-01");
    expect((await getHistory(store, "p-hist-wait", at("2028-02-02", 9))).days).toHaveLength(1);
  });

  it("shows a partly played day without a tier or rank, and doesn't count it", async () => {
    const date = "2028-03-01";
    const today = await getToday(store, "p-hist-half", at(date, 9), "https://x");
    await submitGuess(store, "p-hist-half", today.questions[0].id, 500, at(date, 9));
    await finalize(date);

    const history = await getHistory(store, "p-hist-half", at("2028-03-02", 9));
    expect(history.days).toHaveLength(1);
    const [day] = history.days;
    expect(day.answered).toBe(1);
    expect(day.complete).toBe(false);
    expect(day.tier).toBeNull();
    expect(day.topPercent).toBeNull();
    expect(history).toMatchObject({ played: 0, average: null, best: null, streak: 0, longestStreak: 0 });
  });

  it("is empty for a new sheep", async () => {
    expect(await getHistory(store, "p-hist-new", at("2028-03-02", 9))).toEqual({
      today: "2028-03-02",
      days: [],
      played: 0,
      average: null,
      best: null,
      streak: 0,
      longestStreak: 0,
      signedIn: false,
      playable: [],
    });
  });
});

describe("a past day in full", () => {
  const finalize = (date: string) => finalizePastDays(store, at(addDays(date, 1), 0.1));

  it("shows the final reveal for every question played, matching the history", async () => {
    for (const date of ["2028-05-01", "2028-05-02", "2028-05-04"]) {
      await playDay("p-past", date);
      await finalize(date);
    }
    const now = at("2028-05-06", 9);
    const res = await getPastDay(store, "p-past", "2028-05-02", now);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const { day, questions, unanswered, previous, next } = res.data;
    expect(questions.map((q) => q.position)).toEqual([1, 2, 3, 4, 5]);
    expect(unanswered).toEqual([]);
    expect(questions.every((q) => !q.provisional && q.guess === 500)).toBe(true);
    expect(day.total).toBe(questions.reduce((sum, q) => sum + q.score, 0));
    const history = await getHistory(store, "p-past", now);
    expect(day).toEqual(history.days.find((d) => d.date === "2028-05-02"));
    // Steps through the days played, skipping the gap.
    expect([previous, next]).toEqual(["2028-05-01", "2028-05-04"]);
    const last = await getPastDay(store, "p-past", "2028-05-04", now);
    expect(last.ok && [last.data.previous, last.data.next]).toEqual(["2028-05-02", null]);
  });

  it("is the same 404 for today, the future, an unlocked day, a day not played and junk", async () => {
    await playDay("p-past-404", "2028-06-01");
    await finalize("2028-06-01");
    await playDay("p-past-404", "2028-06-02"); // played, not locked yet
    await playDay("p-past-404", "2028-06-03"); // today
    await playDay("p-other", "2028-05-31"); // someone else's day
    await finalize("2028-05-31");
    const now = at("2028-06-03", 0.02); // before the job locks 06-02
    for (const date of ["2028-06-03", "2028-06-04", "2028-06-02", "2028-05-31", "2028-6-1", "../today", ""]) {
      const res = await getPastDay(store, "p-past-404", date, now);
      expect(res.ok).toBe(false);
      if (!res.ok) expect([res.status, res.error.code]).toEqual([404, "not_found"]);
    }
    expect((await getPastDay(store, "p-past-404", "2028-06-01", now)).ok).toBe(true);
  });

  it("never shows a skipped question's prompt or answer", async () => {
    const date = "2028-07-01";
    const today = await getToday(store, "p-past-half", at(date, 9), "https://x");
    await submitGuess(store, "p-past-half", today.questions[1].id, 500, at(date, 9));
    await submitGuess(store, "p-past-half", today.questions[3].id, 500, at(date, 9));
    await finalize(date);

    const res = await getPastDay(store, "p-past-half", date, at("2028-07-02", 9));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.questions.map((q) => q.position)).toEqual([2, 4]);
    expect(res.data.unanswered).toEqual([1, 3, 5]);
    const body = JSON.stringify(res.data);
    for (const i of [0, 2, 4]) {
      expect(body).not.toContain(today.questions[i].prompt);
      expect(body).not.toContain(today.questions[i].id);
    }
  });
});

describe("playing past days late", () => {
  // Shared store: these dates (2029) are used by no other test.
  const finalize = (date: string) => finalizePastDays(store, at(addDays(date, 1), 0.1));
  let accounts = 0;
  const signedIn = async (player: string) => {
    await store.createAccount({ auth_user_id: `auth-late-${(accounts += 1)}`, player_id: player });
    return player;
  };
  /** A closed day with its fake crowd, plus `player`'s on-time guesses on these positions. */
  const closedDay = async (date: string, player?: string, positions: number[] = []) => {
    const today = await getToday(store, player ?? "p-late-nobody", at(date, 9), "https://x");
    for (const p of positions) await submitGuess(store, player ?? "", today.questions[p - 1].id, 500, at(date, 9));
    await finalize(date);
    return today.questions;
  };
  const playAllLate = async (player: string, date: string, now: Date, value = 700) => {
    const day = await getLateDay(store, player, date, now);
    if (!day.ok) throw new Error(day.error.error);
    const reveals = [];
    for (const q of day.data.questions.filter((x) => !x.answered)) {
      const res = await submitLateGuess(store, player, q.id, value, now);
      if (!res.ok) throw new Error(res.error.error);
      reveals.push(res.data);
    }
    return reveals;
  };

  it("is for signed-in players only", async () => {
    const questions = await closedDay("2029-01-01");
    const now = at("2029-01-05", 9);
    const day = await getLateDay(store, "p-late-anon", "2029-01-01", now);
    expect(!day.ok && [day.status, day.error.code]).toEqual([401, "signed_out"]);
    const guess = await submitLateGuess(store, "p-late-anon", questions[0].id, 500, now);
    expect(!guess.ok && [guess.status, guess.error.code]).toEqual([401, "signed_out"]);
  });

  it("scores against the day's final median, and never sends a question's answer before the guess", async () => {
    const player = await signedIn("p-late-score");
    await closedDay("2029-01-10");
    const now = at("2029-01-20", 9);
    const day = await getLateDay(store, player, "2029-01-10", now);
    expect(day.ok).toBe(true);
    if (!day.ok) return;
    expect(day.data.puzzle).toBeGreaterThan(0);
    expect(day.data.questions).toHaveLength(5);
    for (const q of day.data.questions) {
      expect(Object.keys(q).sort()).toEqual(["answered", "guessCount", "id", "max", "min", "position", "prompt", "unit"]);
      const row = await store.question(q.id);
      expect(JSON.stringify(q)).not.toContain(String(row?.actual_answer));
    }

    const q = day.data.questions[0];
    const before = await store.questionStats(q.id);
    const res = await submitLateGuess(store, player, q.id, 1234, now);
    expect(res.ok).toBe(true);
    if (!res.ok || !before) return;
    expect(res.data).toMatchObject({ late: true, provisional: false, guess: 1234, median: before.median });
    expect(res.data.score).toBe(scoreGuess(1234, before.median));
    expect(res.data.actual).toBe((await store.question(q.id))?.actual_answer);
  });

  it("never changes the day's crowd, scores, ranks or anyone's streak", async () => {
    const player = await signedIn("p-late-still");
    const date = "2029-02-01";
    for (const d of ["2029-01-30", "2029-01-31"]) {
      await playDay(player, d);
      await finalize(d);
    }
    const questions = await closedDay(date);
    await playDay(player, "2029-02-02");
    await finalize("2029-02-02");
    const now = at("2029-02-03", 9);
    const ids = questions.map((q) => q.id);
    const snapshot = async () => ({
      stats: await Promise.all(ids.map((id) => store.questionStats(id))),
      values: await Promise.all(ids.map((id) => store.guessValues(id))),
      day: await store.dayStats(date),
      results: await store.dailyTotals(date, 0),
      streak: await getStreak(store, player, now),
    });
    const before = await snapshot();
    expect(before.streak).toBe(1); // 2029-02-01 was missed

    await playAllLate(player, date, now);
    expect(await snapshot()).toEqual(before);
    const history = await getHistory(store, player, now);
    expect(history).toMatchObject({ streak: 1, longestStreak: 2, played: 3 });
    expect(await getStreak(store, player, now)).toBe(1);
  });

  it("shows a late day in the history, labelled, with where it would have placed and no rank", async () => {
    const player = await signedIn("p-late-hist");
    await closedDay("2029-03-01");
    const now = at("2029-03-05", 9);
    const before = await getHistory(store, player, now);
    expect(before.signedIn).toBe(true);
    expect(before.playable).toContain("2029-03-01");
    expect(before.days.some((d) => d.date === "2029-03-01")).toBe(false);

    const reveals = await playAllLate(player, "2029-03-01", now);
    const after = await getHistory(store, player, now);
    expect(after.playable).not.toContain("2029-03-01");
    const day = after.days.find((d) => d.date === "2029-03-01");
    expect(day).toMatchObject({ answered: 5, late: 5, complete: false, topPercent: null });
    expect(day?.total).toBe(reveals.reduce((sum, r) => sum + r.score, 0));
    expect(day?.tier).not.toBeNull();
    expect(day?.wouldHavePlaced).toBeGreaterThanOrEqual(1);
    // Days played, average and best are on-time only.
    expect(after).toMatchObject({ played: 0, average: null, best: null, streak: 0 });

    const past = await getPastDay(store, player, "2029-03-01", now);
    expect(past.ok && past.data.questions.every((q) => q.late)).toBe(true);
    expect(past.ok && past.data.playLate).toBe("no");
  });

  it("finishes a partly played day late, keeping the on-time guesses", async () => {
    const player = await signedIn("p-late-half");
    await closedDay("2029-04-01", player, [1, 2]);
    const now = at("2029-04-03", 9);
    const half = await getPastDay(store, player, "2029-04-01", now);
    expect(half.ok && half.data.playLate).toBe("yes");
    const day = await getLateDay(store, player, "2029-04-01", now);
    expect(day.ok && day.data.questions.map((q) => q.answered)).toEqual([true, true, false, false, false]);

    const reveals = await playAllLate(player, "2029-04-01", now);
    expect(reveals.map((r) => r.position)).toEqual([3, 4, 5]);
    const past = await getPastDay(store, player, "2029-04-01", now);
    expect(past.ok).toBe(true);
    if (!past.ok) return;
    expect(past.data.questions.map((q) => q.late)).toEqual([false, false, true, true, true]);
    expect(past.data.day).toMatchObject({ answered: 5, late: 3, complete: false, topPercent: null });
    expect(past.data.day.total).toBe(past.data.questions.reduce((sum, q) => sum + q.score, 0));
    expect(past.data.playLate).toBe("no");
  });

  it("offers a signed-out player a sign-in to finish a partly played day", async () => {
    await closedDay("2029-04-10", "p-late-half-anon", [1]);
    const past = await getPastDay(store, "p-late-half-anon", "2029-04-10", at("2029-04-12", 9));
    expect(past.ok && past.data.playLate).toBe("sign_in");
  });

  it("refuses today, the future, an unlocked day, before launch and junk with the same 404", async () => {
    const player = await signedIn("p-late-404");
    await closedDay("2029-05-01");
    await getToday(store, "p-late-404-other", at("2029-05-02", 9), "https://x"); // not finalized yet
    const today = await getToday(store, player, at("2029-05-03", 9), "https://x");
    const tomorrow = await getToday(store, "p-late-404-other", at("2029-05-04", 9), "https://x");
    const now = at("2029-05-03", 9);
    for (const date of ["2029-05-03", "2029-05-04", "2029-05-02", "2026-12-01", "2029-5-1", "../x", "", 42]) {
      const res = await getLateDay(store, player, date, now);
      expect(!res.ok && [res.status, res.error.code]).toEqual([404, "not_found"]);
    }
    for (const id of [today.questions[0].id, tomorrow.questions[0].id, "nope", "", 7]) {
      const res = await submitLateGuess(store, player, id, 500, now);
      expect(!res.ok && [res.status, res.error.code]).toEqual([404, "not_found"]);
    }
    expect((await getLateDay(store, player, "2029-05-01", now)).ok).toBe(true);
  });

  it("refuses a question answered on time, a second late guess and a bad number", async () => {
    const player = await signedIn("p-late-twice");
    const questions = await closedDay("2029-06-01", player, [1]);
    const now = at("2029-06-02", 9);
    const onTime = await submitLateGuess(store, player, questions[0].id, 500, now);
    expect(!onTime.ok && [onTime.status, onTime.error.code]).toEqual([409, "duplicate"]);
    const bad = await submitLateGuess(store, player, questions[1].id, -3, now);
    expect(!bad.ok && [bad.status, bad.error.code]).toEqual([400, "invalid"]);
    expect((await submitLateGuess(store, player, questions[1].id, 500, now)).ok).toBe(true);
    const again = await submitLateGuess(store, player, questions[1].id, 900, now);
    expect(!again.ok && [again.status, again.error.code]).toEqual([409, "duplicate"]);
  });

  it("lets an on-time guess win if a sign-in brings one in for a question played late", async () => {
    const player = await signedIn("p-late-clash");
    const questions = await closedDay("2029-07-01", "p-late-clash-device", [1, 2, 3, 4, 5]);
    const now = at("2029-07-02", 9);
    await playAllLate(player, "2029-07-01", now);
    // Signing in on the device that played it on time folds that day in.
    await store.mergePlayerDays("p-late-clash-device", player, { move: ["2029-07-01"], swap: [] });
    const history = await getHistory(store, player, now);
    const day = history.days.find((d) => d.date === "2029-07-01");
    expect(day).toMatchObject({ answered: 5, late: 0, complete: true, wouldHavePlaced: null });
    expect(day?.topPercent).toBeGreaterThanOrEqual(1);
    const past = await getPastDay(store, player, "2029-07-01", now);
    expect(past.ok && past.data.questions.every((q) => !q.late && q.guess === 500)).toBe(true);
    expect(questions).toHaveLength(5);
  });
});
