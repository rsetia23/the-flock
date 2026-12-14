/** 1234567 → "1,234,567". Values under 10 keep up to one decimal. */
export const formatNumber = (n: number): string =>
  n < 10
    ? n.toLocaleString("en-US", { maximumFractionDigits: 1 })
    : Math.round(n).toLocaleString("en-US");

/**
 * Short axis labels. Guesses are whole numbers of at least 1, so labels are too:
 * 1.8 → "2", 0.4 → "1", 248.1 → "250", 2481 → "2.5K", 3.4e6 → "3.4M".
 */
export const formatCompact = (n: number): string =>
  n < 100
    ? String(Math.max(1, Math.round(n)))
    : new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 2 }).format(n);
