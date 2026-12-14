import { tierById, type TierId } from "./tiers";

/** "pending": the question's score is still held back (too few guesses). */
export type ShareMark = TierId | "voided" | "pending";

export interface ShareInput {
  puzzle: number;
  /** Null while any score is held back: the share says "early sheep" in its place. */
  total: number | null;
  maxTotal: number;
  marks: readonly ShareMark[];
  url: string;
  /** "Top X% today". Left out while null (early sheep) or outside the top half. */
  topPercent?: number | null;
  /** Shown from 2 days up; a 1-day streak isn't worth the line. */
  streak?: number;
  /** One of today's prompts, to get friends guessing. Never an answer. */
  teaser?: string | null;
}

const VOIDED_EMOJI = "➖";
const PENDING_EMOJI = "❔";
const markEmoji = (m: ShareMark) =>
  m === "voided" ? VOIDED_EMOJI : m === "pending" ? PENDING_EMOJI : tierById(m).emoji;
/** Rank only goes in the share text when it's worth bragging about. */
export const SHARE_RANK_MAX_TOP_PERCENT = 50;
const MAX_TEASER_LENGTH = 110;

const clip = (text: string, max: number) => {
  const t = text.trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
};

export const shareText = ({ puzzle, total, maxTotal, marks, url, topPercent, streak, teaser }: ShareInput): string => {
  const row = marks.map(markEmoji).join("");
  const brag = [
    topPercent != null && topPercent <= SHARE_RANK_MAX_TOP_PERCENT ? `Top ${topPercent}% today` : null,
    streak != null && streak >= 2 ? `🧶 ${streak}-day streak` : null,
  ].filter((s): s is string => s !== null);
  const score = total === null ? "🐑 early sheep" : `${total}/${maxTotal}`;
  const lines = [`The Flock #${puzzle} · ${score}`, row];
  if (brag.length > 0) lines.push(brag.join(" · "));
  if (teaser && teaser.trim()) lines.push("", `🐑 "${clip(teaser, MAX_TEASER_LENGTH)}" What would the flock guess?`);
  lines.push(url);
  return lines.join("\n");
};

export interface FinalShareInput {
  puzzle: number;
  total: number;
  maxTotal: number;
  marks: readonly ShareMark[];
  url: string;
  /** Final "Top X%". Left out while null (small flock) or outside the top half. */
  topPercent: number | null;
  players: number;
}

/**
 * Share text for a locked day, from yesterday's recap. No teaser: that puzzle
 * can't be played any more, so it points friends at today's instead.
 */
export const finalShareText = ({ puzzle, total, maxTotal, marks, url, topPercent, players }: FinalShareInput): string => {
  const lines = [`The Flock #${puzzle} · final ${total}/${maxTotal}`, marks.map(markEmoji).join("")];
  if (topPercent !== null && topPercent <= SHARE_RANK_MAX_TOP_PERCENT) {
    lines.push(`Top ${topPercent}% of ${players.toLocaleString("en-US")} sheep`);
  }
  lines.push(`🐑 Today's flock is grazing: ${url}`);
  return lines.join("\n");
};

/**
 * The prompt to tease in the share text: the player's best-scoring counted
 * question (first one on ties), so they're showing off one they nailed.
 */
export const teaserPrompt = (
  rows: readonly { prompt: string; score: number; voided: boolean }[],
): string | null => {
  let best: { prompt: string; score: number } | null = null;
  for (const r of rows) {
    if (!r.voided && (best === null || r.score > best.score)) best = r;
  }
  return best?.prompt ?? null;
};
