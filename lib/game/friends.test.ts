import { describe, expect, it } from "vitest";
import {
  FRIENDS,
  INVITE_CODE_LENGTH,
  friendPair,
  groupMarkers,
  inviteCodeFrom,
  isInviteCode,
  rankBoard,
  validateDisplayName,
  type BoardEntry,
} from "./friends";

describe("validateDisplayName", () => {
  it("trims and collapses spaces", () => {
    expect(validateDisplayName("  Ada   Lovelace ")).toEqual({ ok: true, value: "Ada Lovelace" });
  });

  it("strips invisible characters", () => {
    expect(validateDisplayName("A\u200bda\u202e\n")).toEqual({ ok: true, value: "Ada" });
  });

  it.each([[null], [undefined], [7], [{}], [""], ["   "], ["\u200b"]])("rejects %p", (raw) => {
    expect(validateDisplayName(raw).ok).toBe(false);
  });

  it("counts characters, not UTF-16 units", () => {
    expect(validateDisplayName("🐑".repeat(FRIENDS.nameMaxLength)).ok).toBe(true);
    expect(validateDisplayName("a".repeat(FRIENDS.nameMaxLength + 1)).ok).toBe(false);
  });
});

describe("invite codes", () => {
  it("builds a code from random numbers, using only allowed letters", () => {
    const low = inviteCodeFrom(Array(INVITE_CODE_LENGTH).fill(0));
    const high = inviteCodeFrom(Array(INVITE_CODE_LENGTH).fill(0.999999));
    expect(low).toBe("2".repeat(INVITE_CODE_LENGTH));
    expect(high).toBe("z".repeat(INVITE_CODE_LENGTH));
    expect(isInviteCode(low)).toBe(true);
    expect(isInviteCode(high)).toBe(true);
  });

  it("needs exactly one number per letter", () => {
    expect(() => inviteCodeFrom([0.5])).toThrow();
  });

  it.each([[null], [42], ["short"], ["2".repeat(INVITE_CODE_LENGTH + 1)], ["0".repeat(INVITE_CODE_LENGTH)], ["A".repeat(INVITE_CODE_LENGTH)]])(
    "rejects %p",
    (raw) => {
      expect(isInviteCode(raw)).toBe(false);
    },
  );
});

describe("friendPair", () => {
  it("puts the smaller id first, whichever order it gets", () => {
    expect(friendPair("b", "a")).toEqual(["a", "b"]);
    expect(friendPair("a", "b")).toEqual(["a", "b"]);
  });
});

describe("rankBoard", () => {
  const e = (name: string, total: number, answered: number, you = false): BoardEntry => ({ name, total, answered, you });

  it("ranks finished sheep by total, ties sharing a rank, then lists those still grazing", () => {
    const board = rankBoard(
      [e("Cy", 300, 5), e("Bo", 410, 5), e("Me", 300, 5, true), e("Al", 90, 2), e("Di", 120, 4), e("Ed", 200, 5)],
      5,
    );
    expect(board.map((r) => [r.name, r.rank])).toEqual([
      ["Bo", 1],
      ["Me", 2],
      ["Cy", 2],
      ["Ed", 4],
      ["Di", null],
      ["Al", null],
    ]);
    expect(board.map((r) => r.finished)).toEqual([true, true, true, true, false, false]);
  });

  it("handles an empty board", () => {
    expect(rankBoard([], 5)).toEqual([]);
  });
});

describe("groupMarkers", () => {
  it("merges guesses closer than the gap and keeps the rest apart", () => {
    const groups = groupMarkers([{ pct: 50 }, { pct: 10 }, { pct: 14 }, { pct: 90 }], 8);
    expect(groups.map((g) => g.members.map((m) => m.pct))).toEqual([[10, 14], [50], [90]]);
    expect(groups[0].pct).toBe(12);
  });

  it("chains close neighbours into one group", () => {
    const groups = groupMarkers([{ pct: 10 }, { pct: 16 }, { pct: 22 }], 8);
    expect(groups).toHaveLength(1);
  });

  it("returns nothing for no friends", () => {
    expect(groupMarkers([], 8)).toEqual([]);
  });
});
