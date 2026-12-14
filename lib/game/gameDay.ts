import { GAME_TZ, LAUNCH_DATE } from "./config";

/** A calendar date "YYYY-MM-DD" in the game time zone. */
export type GameDate = string;

const DAY_MS = 86_400_000;

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: GAME_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const zonedParts = (instant: Date) => {
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(partsFormatter.formatToParts(instant).find((p) => p.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
};

const pad = (n: number) => String(n).padStart(2, "0");

const parseDate = (date: GameDate): [number, number, number] => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new Error(`Bad game date ${date}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
};

const utcMidnight = (date: GameDate): number => {
  const [y, m, d] = parseDate(date);
  return Date.UTC(y, m - 1, d);
};

const formatUtcDate = (ms: number): GameDate => {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
};

/** Offset of the game zone from UTC at an instant, in ms (e.g. -5h in EST). */
const zoneOffsetMs = (instant: Date): number => {
  const p = zonedParts(instant);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
};

/** The game date (America/New_York calendar date) at an instant. */
export const gameDateOf = (instant: Date): GameDate => {
  const p = zonedParts(instant);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
};

export const addDays = (date: GameDate, days: number): GameDate =>
  formatUtcDate(utcMidnight(date) + days * DAY_MS);

/** Whole days from `from` to `to` (positive if `to` is later). */
export const daysBetween = (from: GameDate, to: GameDate): number =>
  Math.round((utcMidnight(to) - utcMidnight(from)) / DAY_MS);

export const puzzleNumber = (date: GameDate): number => daysBetween(LAUNCH_DATE, date) + 1;

/** The UTC instant when a game date starts (midnight in the game zone). */
export const startOfGameDate = (date: GameDate): Date => {
  const guess = utcMidnight(date);
  const first = guess - zoneOffsetMs(new Date(guess));
  // Re-check in case a DST change sits between the guess and the answer.
  const second = guess - zoneOffsetMs(new Date(first));
  return new Date(second);
};

/** When the next puzzle unlocks. */
export const nextGameDayStart = (now: Date): Date =>
  startOfGameDate(addDays(gameDateOf(now), 1));
