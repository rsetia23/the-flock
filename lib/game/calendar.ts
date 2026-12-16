import { addDays, type GameDate } from "./gameDay";

/** "2026-12" for any date in December 2026. */
export type GameMonth = string;

export const monthOf = (date: GameDate): GameMonth => date.slice(0, 7);

export const addMonths = (month: GameMonth, n: number): GameMonth => {
  const [y, m] = month.split("-").map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};

/**
 * The month as weeks of 7, Sunday first. Days outside the month are null,
 * so every week is full and the first day sits under its weekday.
 */
export const monthGrid = (month: GameMonth): (GameDate | null)[][] => {
  const first: GameDate = `${month}-01`;
  const lead = new Date(`${first}T12:00:00Z`).getUTCDay();
  const cells: (GameDate | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; monthOf(d) === month; d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (GameDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
};

const monthLabel = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" });

/** "2026-12" → "December 2026". */
export const formatMonth = (month: GameMonth): string => monthLabel.format(new Date(`${month}-15T12:00:00Z`));
