import { describe, expect, it, vi } from "vitest";
import { HILL_BUCKETS, startOfGameDate } from "@/lib/game";
import { finalizePastDays, getResults, getReveal, getStreak, getToday, submitGuess } from "./game";
import { createMemoryStore } from "./store/memory";

// The memory store seeds each date with a fake crowd of 120 sheep.
const store = createMemoryStore();
const at = (date: string, hours: number) => new Date(startOfGameDate(date).getTime() + hours * 3_600_000);

const playDay = async (player: string, date: string, value = 500) => {
  const now = at(date, 12);
  const today = await getToday(store, player, now);
  for (const q of today.questions) {
    const res = await submitGuess(store, player, q.id, value, now);
    expect(res.ok).toBe(true);
  }
  return today;
};

describe("today", () => {
  it("never sends answers or crowd stats", async () => {
    const today = await getToday(store, "p-today", at("2027-01-10", 9));
    expect(today.questions).toHaveLength(5);
    for (const q of today.questions) {
      expect(Object.keys(q).sort()).toEqual(["answered", "guessCount", "id", "max", "min", "position", "prompt", "unit"]);
    }
  });
});

describe("guessing", () => {
  it("closes a pasture once its day is over", async () => {
    const yesterday = await getToday(store, "p-late", at("2027-01-11", 12));
    const res = await submitGuess(store, "p-late", yesterday.questions[0].id, 100, at("2027-01-12", 0.01));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(410);
  });

  it("hides tomorrow's questions", async () => {
    const tomorrow = await getToday(store, "p-early", at("2027-01-13", 12));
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
    expect((await getToday(store, "p-recap", at(next, 0.02))).yesterday).toBeNull();

    await finalizePastDays(store, at(next, 0.1));
    const { yesterday } = await getToday(store, "p-recap", at(next, 9));
    expect(yesterday).not.toBeNull();
    if (!yesterday) return;
    const day = (await store.playerDailyResults("p-recap")).find((r) => r.game_date === date);
    expect(yesterday.date).toBe(date);
    expect(yesterday.total).toBe(day?.total);
    expect(yesterday.maxTotal).toBe(500);
    expect(yesterday.players).toBeGreaterThanOrEqual(20);
    expect(yesterday.topPercent).toBeGreaterThanOrEqual(1);
    // Totals and rank only: no answers or crowd stats.
    expect(Object.keys(yesterday).sort()).toEqual(["date", "maxTotal", "players", "puzzle", "topPercent", "total"]);

    // Only for the day right before today.
    expect((await getToday(store, "p-recap", at("2027-09-03", 9))).yesterday).toBeNull();
  });

  it("never stops today's game from loading", async () => {
    const broken = {
      ...store,
      playerDailyResults: async () => {
        throw new Error("database hiccup");
      },
    };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const today = await getToday(broken, "p-hiccup", at("2027-09-02", 9));
    expect(today.questions).toHaveLength(5);
    expect(today.yesterday).toBeNull();
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });

  it("is null for a player who skipped or didn't finish yesterday", async () => {
    const date = "2027-10-10";
    const today = await getToday(store, "p-half", at(date, 9));
    await submitGuess(store, "p-half", today.questions[0].id, 500, at(date, 9));
    await finalizePastDays(store, at("2027-10-11", 0.1));
    expect((await getToday(store, "p-half", at("2027-10-11", 9))).yesterday).toBeNull();
    expect((await getToday(store, "p-never", at("2027-10-11", 9))).yesterday).toBeNull();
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

describe("voided questions", () => {
  it("are left out of the total and the max", async () => {
    const date = "2027-03-01";
    const today = await getToday(store, "p-void", at(date, 8));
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
    await playDay("p-hill-early", "2027-06-02");
    const small = { ...store, guessCounts: async (ids: readonly string[]) => Object.fromEntries(ids.map((id) => [id, 3])) };
    const res = await getResults(small, "p-hill-early", at("2027-06-02", 14), "https://x");
    expect(res.ok && res.data.topPercent).toBeNull();
    expect(res.ok && res.data.hill).toBeNull();
  });
});

describe("stale stats under load", () => {
  it("lets exactly one request claim a refresh", async () => {
    const today = await getToday(store, "p-claim", at("2027-05-01", 9));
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
    const today = await getToday(store, "p-burst-0", at(date, 9));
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
