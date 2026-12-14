/**
 * The winter look runs from Dec 18 through Dec 26 (inclusive), by the calendar
 * date in the game time zone. Dates are [month, day], 1-based. A window may
 * also wrap over New Year (e.g. Dec 1 to Jan 1).
 */
export const WINTER_START: readonly [number, number] = [12, 18];
export const WINTER_END: readonly [number, number] = [12, 26];

const ordinal = (month: number, day: number) => month * 100 + day;

/** Is this calendar date inside the winter window? */
export const isWinter = (month: number, day: number): boolean => {
  const d = ordinal(month, day);
  const start = ordinal(...WINTER_START);
  const end = ordinal(...WINTER_END);
  return start <= end ? d >= start && d <= end : d >= start || d <= end;
};
