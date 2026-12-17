import { describe, expect, it } from "vitest";
import { SUGGESTION } from "@/lib/game";
import { createMemoryStore } from "./store/memory";
import { submitSuggestion } from "./suggestions";

const store = createMemoryStore();
const t0 = new Date("2027-03-01T15:00:00Z");
const later = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);

describe("submitSuggestion", () => {
  it("saves a tidied suggestion for the admin to read", async () => {
    const res = await submitSuggestion(store, "s-save", "  How many   bricks in the Empire State Building? ", t0);
    expect(res).toEqual({ ok: true, data: { saved: true } });
    const [newest] = await store.recentSuggestions(1);
    expect(newest).toMatchObject({ player_id: "s-save", text: "How many bricks in the Empire State Building?" });
  });

  it("rejects bad input without saving", async () => {
    const res = await submitSuggestion(store, "s-bad", "hi", t0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
    expect(await store.suggestionCountSince("s-bad", new Date(0))).toBe(0);
  });

  it("limits each player per hour, then lets them back in", async () => {
    const { max } = SUGGESTION.perPlayer;
    for (let i = 0; i < max; i++) {
      expect((await submitSuggestion(store, "s-many", `Question number ${i}?`, later(i))).ok).toBe(true);
    }
    const blocked = await submitSuggestion(store, "s-many", "One more question?", later(max));
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.status).toBe(429);
    // Someone else isn't affected.
    expect((await submitSuggestion(store, "s-other", "Another player's question?", later(max))).ok).toBe(true);
    // Just over an hour after the first one, a slot opens.
    expect((await submitSuggestion(store, "s-many", "One more question?", later(61))).ok).toBe(true);
  });

  it("lists the newest first", async () => {
    await submitSuggestion(store, "s-order", "The older question?", later(500));
    await submitSuggestion(store, "s-order", "The newer question?", later(501));
    const [first, second] = await store.recentSuggestions(2);
    expect([first.text, second.text]).toEqual(["The newer question?", "The older question?"]);
  });
});
