/**
 * Seasonal looks, by the calendar date in the game time zone. Dates are
 * [month, day], 1-based, and both ends are inclusive. A window may wrap over
 * New Year (e.g. Dec 31 to Jan 1). Windows must not overlap: the first match wins.
 */
export type Season = "winter" | "nye";

export interface SeasonWindow {
  season: Season;
  start: readonly [number, number];
  end: readonly [number, number];
}

export const SEASONS: readonly SeasonWindow[] = [
  // Snow and Santa hats.
  { season: "winter", start: [12, 17], end: [12, 30] },
  // New Year's Eve and Day: fireworks, confetti and party hats.
  { season: "nye", start: [12, 31], end: [1, 1] },
];

/** Month and day as one comparable number: Dec 17 is 1217. */
export const ordinal = (month: number, day: number): number => month * 100 + day;

/** Is this ordinal date inside the window from start to end? */
export const inWindow = (d: number, start: number, end: number): boolean =>
  start <= end ? d >= start && d <= end : d >= start || d <= end;

/** The season on this calendar date, or null for the everyday look. */
export const seasonOn = (month: number, day: number): Season | null => {
  const d = ordinal(month, day);
  const hit = SEASONS.find((w) => inWindow(d, ordinal(...w.start), ordinal(...w.end)));
  return hit ? hit.season : null;
};

/** Is this string one of the season names (e.g. a data-season value)? */
export const isSeason = (v: string | null): v is Season => SEASONS.some((w) => w.season === v);
