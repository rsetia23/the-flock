import { tierById, type TierId } from "./tiers";

export type ShareMark = TierId | "voided";

export interface ShareInput {
  puzzle: number;
  total: number;
  maxTotal: number;
  marks: readonly ShareMark[];
  url: string;
}

const VOIDED_EMOJI = "➖";

export const shareText = ({ puzzle, total, maxTotal, marks, url }: ShareInput): string => {
  const row = marks.map((m) => (m === "voided" ? VOIDED_EMOJI : tierById(m).emoji)).join("");
  return `The Flock #${puzzle} · ${total}/${maxTotal}\n${row}\n${url}`;
};
