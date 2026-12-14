import { describe, expect, it } from "vitest";
import { validateGuess } from "./validation";
import { streakOf } from "./streak";
import { finalShareText, shareText, teaserPrompt } from "./share";
import { playerDays } from "./totals";
import { formatCompact, formatNumber } from "./format";

describe("validateGuess", () => {
  const bounds = { min_valid: 1, max_valid: 1_000_000 };

  it("accepts a whole number in range", () => {
    expect(validateGuess(1665, bounds)).toEqual({ ok: true, value: 1665 });
  });

  it.each([[0], [-5], [1.5], [Number.NaN], [Infinity], ["100"], [null], [undefined], [{}]])(
    "rejects %p",
    (raw) => {
      expect(validateGuess(raw, bounds).ok).toBe(false);
    },
  );

  it("rejects out of range", () => {
    expect(validateGuess(1_000_001, bounds).ok).toBe(false);
    expect(validateGuess(5, { min_valid: 10, max_valid: 100 }).ok).toBe(false);
  });
});

describe("streakOf", () => {
  it("counts back from today", () => {
    expect(streakOf(["2026-12-10", "2026-12-11", "2026-12-12"], "2026-12-12")).toBe(3);
  });

  it("stays alive if today isn't done yet", () => {
    expect(streakOf(["2026-12-10", "2026-12-11"], "2026-12-12")).toBe(2);
  });

  it("breaks on a gap", () => {
    expect(streakOf(["2026-12-08", "2026-12-10", "2026-12-11", "2026-12-12"], "2026-12-12")).toBe(3);
    expect(streakOf(["2026-12-10"], "2026-12-12")).toBe(0);
  });

  it("is 0 with no history", () => {
    expect(streakOf([], "2026-12-12")).toBe(0);
  });
});

describe("shareText", () => {
  it("matches the spec format", () => {
    expect(
      shareText({
        puzzle: 142,
        total: 412,
        maxTotal: 500,
        marks: ["bellwether", "bellwether", "flock", "herd", "flock"],
        url: "https://theflock.example",
      }),
    ).toBe("The Flock #142 · 412/500\n🟧🟧🟩⬛🟩\nhttps://theflock.example");
  });

  it("marks voided questions", () => {
    expect(
      shareText({ puzzle: 1, total: 80, maxTotal: 400, marks: ["voided", "straggler", "lost", "lost", "lost"], url: "x" }),
    ).toBe("The Flock #1 · 80/400\n➖⬜🔲🔲🔲\nx");
  });

  it("adds rank, streak and a teaser question", () => {
    expect(
      shareText({
        puzzle: 3,
        total: 412,
        maxTotal: 500,
        marks: ["bellwether", "bellwether", "flock", "herd", "flock"],
        url: "https://x",
        topPercent: 12,
        streak: 9,
        teaser: "How many bones are in a giraffe's neck?",
      }),
    ).toBe(
      "The Flock #3 · 412/500\n🟧🟧🟩⬛🟩\nTop 12% today · 🧶 9-day streak\n\n" +
        '🐑 "How many bones are in a giraffe\'s neck?" What would the flock guess?\nhttps://x',
    );
  });

  it("leaves out a rank outside the top half", () => {
    const base = { puzzle: 1, total: 80, maxTotal: 100, marks: ["herd"] as const, url: "x", streak: 3 };
    expect(shareText({ ...base, topPercent: 50 })).toContain("Top 50% today · 🧶 3-day streak");
    expect(shareText({ ...base, topPercent: 51 })).toBe("The Flock #1 · 80/100\n⬛\n🧶 3-day streak\nx");
  });

  it("skips a 1-day streak and an unknown rank", () => {
    const text = shareText({ puzzle: 1, total: 80, maxTotal: 100, marks: ["herd"], url: "x", topPercent: null, streak: 1 });
    expect(text).toBe("The Flock #1 · 80/100\n⬛\nx");
  });

  it("holds back the total and pending marks while the flock is small", () => {
    expect(
      shareText({ puzzle: 2, total: null, maxTotal: 500, marks: ["pending", "pending", "herd", "pending", "voided"], url: "x" }),
    ).toBe("The Flock #2 · 🐑 early sheep\n❔❔⬛❔➖\nx");
  });

  it("shares a locked day with its final rank and today's link", () => {
    const base = { puzzle: 3, total: 412, maxTotal: 500, marks: ["bellwether", "bellwether", "flock", "herd", "voided"] as const, url: "https://x", players: 1432 };
    expect(finalShareText({ ...base, topPercent: 8 })).toBe(
      "The Flock #3 · final 412/500\n🟧🟧🟩⬛➖\nTop 8% of 1,432 sheep\n🐑 Today's flock is grazing: https://x",
    );
    expect(finalShareText({ ...base, topPercent: 60 })).toBe(
      "The Flock #3 · final 412/500\n🟧🟧🟩⬛➖\n🐑 Today's flock is grazing: https://x",
    );
    expect(finalShareText({ ...base, topPercent: null }).split("\n")).toHaveLength(3);
  });

  it("clips a long teaser", () => {
    const text = shareText({ puzzle: 1, total: 0, maxTotal: 100, marks: ["lost"], url: "x", teaser: "a".repeat(300) });
    const teaser = text.split("\n")[3];
    expect(teaser.length).toBeLessThan(160);
    expect(teaser).toContain("…");
  });
});

describe("teaserPrompt", () => {
  it("picks the best counted question, first on ties", () => {
    expect(
      teaserPrompt([
        { prompt: "a", score: 50, voided: false },
        { prompt: "b", score: 90, voided: true },
        { prompt: "c", score: 70, voided: false },
        { prompt: "d", score: 70, voided: false },
      ]),
    ).toBe("c");
  });

  it("is null when everything was voided", () => {
    expect(teaserPrompt([{ prompt: "a", score: 10, voided: true }])).toBeNull();
  });
});

describe("playerDays", () => {
  it("sums scores, skipping voided questions but counting them as answered", () => {
    const days = playerDays(
      [
        { player_id: "a", question_id: "q1", score: 80 },
        { player_id: "a", question_id: "q2", score: 50 },
        { player_id: "b", question_id: "q1", score: 10 },
      ],
      new Set(["q2"]),
    );
    expect(days).toEqual([
      { player_id: "a", total: 80, answered: 2 },
      { player_id: "b", total: 10, answered: 1 },
    ]);
  });
});

describe("formatNumber", () => {
  it("adds commas and rounds", () => {
    expect(formatNumber(1665)).toBe("1,665");
    expect(formatNumber(Math.exp(Math.log(13171)))).toBe("13,171");
    expect(formatNumber(5)).toBe("5");
    expect(formatNumber(4.5)).toBe("4.5");
  });
});

describe("formatCompact", () => {
  it("uses 2 significant digits", () => {
    expect(formatCompact(248.1)).toBe("250");
    expect(formatCompact(2481)).toBe("2.5K");
    expect(formatCompact(24_810)).toBe("25K");
  });

  it("never shows a decimal or anything below 1 for small axes", () => {
    expect(formatCompact(1.8)).toBe("2"); // median 18 → low end 1.8
    expect(formatCompact(1.1)).toBe("1");
    expect(formatCompact(0.25)).toBe("1");
    expect(formatCompact(18)).toBe("18");
    expect(formatCompact(99.6)).toBe("100");
  });
});
