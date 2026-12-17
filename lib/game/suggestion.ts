import { SUGGESTION } from "./config";

export type SuggestionCheck = { ok: true; text: string } | { ok: false; error: string };

// Control characters (newlines included) and zero-width/bidi marks that could hide or reorder text.
const INVISIBLE = /[\p{Cc}​-‏‪-‮⁦-⁩﻿]/gu;

/** Server-side check of a suggested question: one tidy line of a sensible length. */
export const validateSuggestion = (raw: unknown): SuggestionCheck => {
  if (typeof raw !== "string") return { ok: false, error: "Suggestion must be text." };
  const text = raw.replace(INVISIBLE, " ").replace(/\s+/g, " ").trim();
  if ([...text].length < SUGGESTION.minLength) return { ok: false, error: "That's a bit short. What should the flock guess?" };
  if ([...text].length > SUGGESTION.maxLength) {
    return { ok: false, error: `Keep it under ${SUGGESTION.maxLength} characters.` };
  }
  return { ok: true, text };
};
