import { describe, expect, it } from "vitest";
import { SUGGESTION } from "./config";
import { validateSuggestion } from "./suggestion";

describe("validateSuggestion", () => {
  it("accepts a question and tidies its spacing", () => {
    expect(validateSuggestion("  How many   keys on a piano? ")).toEqual({ ok: true, text: "How many keys on a piano?" });
  });

  it("flattens newlines and strips invisible characters", () => {
    expect(validateSuggestion("How many\nstairs​ in the‮ Eiffel Tower?")).toEqual({
      ok: true,
      text: "How many stairs in the Eiffel Tower?",
    });
  });

  it.each([[null], [undefined], [42], [{}], [["a question here"]]])("rejects %p", (raw) => {
    expect(validateSuggestion(raw).ok).toBe(false);
  });

  it("rejects blank and too short", () => {
    expect(validateSuggestion("   \n ").ok).toBe(false);
    expect(validateSuggestion("cows?").ok).toBe(false);
  });

  it("counts characters, not UTF-16 units, against the limit", () => {
    expect(validateSuggestion("🐑".repeat(SUGGESTION.maxLength)).ok).toBe(true);
    expect(validateSuggestion("a".repeat(SUGGESTION.maxLength + 1)).ok).toBe(false);
  });
});
