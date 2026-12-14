import { describe, expect, it } from "vitest";
import { validateGuess } from "./validation";
import { streakOf } from "./streak";
import { shareText } from "./share";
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
