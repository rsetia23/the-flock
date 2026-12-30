/**
 * Friends (#12): pure rules for names, invite codes, the friends leaderboard
 * and where friends' sheep go on the meadow.
 */

export const FRIENDS = {
  /** Friends per account: keeps the leaderboard readable and limits abuse. */
  max: 50,
  nameMaxLength: 30,
  /** Invite link lookups and joins, per IP. Codes are long enough that this only blunts scripts. */
  perIp: { max: 30, windowMs: 10 * 60_000 },
} as const;

/** Invite code letters: lowercase, no 0/1/i/l/o to misread. 12 of 31 letters ≈ 59 bits. */
export const INVITE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export const INVITE_CODE_LENGTH = 12;

const INVITE_CODE = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);

export const isInviteCode = (value: unknown): value is string =>
  typeof value === "string" && INVITE_CODE.test(value);

/** A code from random numbers in [0, 1), one per letter (the server passes crypto randomness). */
export const inviteCodeFrom = (random: readonly number[]): string => {
  if (random.length !== INVITE_CODE_LENGTH) throw new Error(`Need ${INVITE_CODE_LENGTH} random numbers`);
  return random.map((r) => INVITE_ALPHABET[Math.min(INVITE_ALPHABET.length - 1, Math.floor(r * INVITE_ALPHABET.length))]).join("");
};

// Control characters, and invisible ones that could make two names look alike or hide text.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

export type NameCheck = { ok: true; value: string } | { ok: false; error: string };

/** The name your friends see: trimmed, spaces collapsed, 1 to 30 characters. */
export const validateDisplayName = (raw: unknown): NameCheck => {
  if (typeof raw !== "string") return { ok: false, error: "Pick a name your friends will know you by." };
  const value = raw.replace(HIDDEN, "").replace(/\s+/g, " ").trim();
  if (value.length === 0) return { ok: false, error: "Pick a name your friends will know you by." };
  if ([...value].length > FRIENDS.nameMaxLength) {
    return { ok: false, error: `Keep it to ${FRIENDS.nameMaxLength} characters.` };
  }
  return { ok: true, value };
};

/** Store each friendship once: the smaller account id first. */
export const friendPair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

// ---------------------------------------------------------------- leaderboard

export interface BoardEntry {
  name: string;
  you: boolean;
  /** Sum of scores on today's counted questions so far. */
  total: number;
  /** Questions answered today. */
  answered: number;
}

export interface RankedEntry extends BoardEntry {
  /** Finished every question. Only finished sheep are ranked. */
  finished: boolean;
  /** 1 = best; ties share a rank (1, 2, 2, 4). Null while still grazing. */
  rank: number | null;
}

/**
 * Today's friends leaderboard: sheep who finished, best total first (ties
 * share a rank), then those still grazing, most answered first. Within a tie
 * you come first, then by name.
 */
export const rankBoard = (entries: readonly BoardEntry[], questionCount: number): RankedEntry[] => {
  const byName = (a: BoardEntry, b: BoardEntry) => Number(b.you) - Number(a.you) || a.name.localeCompare(b.name);
  const finished = entries
    .filter((e) => e.answered >= questionCount)
    .sort((a, b) => b.total - a.total || byName(a, b));
  const grazing = entries
    .filter((e) => e.answered < questionCount)
    .sort((a, b) => b.answered - a.answered || byName(a, b));
  const ranked = finished.map(
    (e): RankedEntry => ({ ...e, finished: true, rank: finished.findIndex((f) => f.total === e.total) + 1 }),
  );
  return [...ranked, ...grazing.map((e): RankedEntry => ({ ...e, finished: false, rank: null }))];
};

// ---------------------------------------------------------------- meadow

export interface MarkerGroup<T> {
  /** Where the group sits, 0..100 (the mean of its members). */
  pct: number;
  members: T[];
}

/**
 * Friends' sheep on the meadow: guesses closer than `gap` (in % of the width)
 * share one sheep, so labels never pile up. Input in any order; groups come
 * out left to right.
 */
export const groupMarkers = <T extends { pct: number }>(items: readonly T[], gap: number): MarkerGroup<T>[] => {
  const groups: MarkerGroup<T>[] = [];
  for (const item of [...items].sort((a, b) => a.pct - b.pct)) {
    const last = groups[groups.length - 1];
    if (last && item.pct - last.members[last.members.length - 1].pct < gap) {
      last.members.push(item);
      last.pct = last.members.reduce((s, m) => s + m.pct, 0) / last.members.length;
    } else {
      groups.push({ pct: item.pct, members: [item] });
    }
  }
  return groups;
};
