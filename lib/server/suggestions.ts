import "server-only";
import { SUGGESTION, validateSuggestion } from "@/lib/game";
import type { SuggestionResponse } from "@/lib/api-types";
import type { Outcome } from "./game";
import type { Store } from "./store";

/**
 * Save a player's suggested question. The per-player limit is counted in the
 * database, so it holds across server instances (unlike the in-memory IP limit).
 */
export const submitSuggestion = async (
  store: Store,
  playerId: string,
  raw: unknown,
  now: Date,
): Promise<Outcome<SuggestionResponse>> => {
  const check = validateSuggestion(raw);
  if (!check.ok) return { ok: false, status: 400, error: { error: check.error, code: "invalid" } };

  const { max, windowMs } = SUGGESTION.perPlayer;
  if ((await store.suggestionCountSince(playerId, new Date(now.getTime() - windowMs))) >= max) {
    return {
      ok: false,
      status: 429,
      error: { error: "That's plenty of ideas for now. Thank you! Try again in an hour.", code: "rate_limited" },
    };
  }

  await store.insertSuggestion({ player_id: playerId, text: check.text, created_at: now.toISOString() });
  return { ok: true, data: { saved: true } };
};
