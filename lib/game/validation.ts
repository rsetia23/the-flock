export interface GuessBounds {
  min_valid: number;
  max_valid: number;
}

export type GuessCheck = { ok: true; value: number } | { ok: false; error: string };

/** Server-side guess validation. Never trust the client. */
export const validateGuess = (raw: unknown, bounds: GuessBounds): GuessCheck => {
  if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw <= 0) {
    return { ok: false, error: "Guess must be a positive whole number." };
  }
  if (raw < bounds.min_valid || raw > bounds.max_valid) {
    return {
      ok: false,
      error: `Guess must be between ${bounds.min_valid.toLocaleString("en-US")} and ${bounds.max_valid.toLocaleString("en-US")}.`,
    };
  }
  return { ok: true, value: raw };
};
