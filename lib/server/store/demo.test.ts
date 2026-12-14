import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createMemoryStore, type ScheduledQuestion } from "./memory";

// The real schedule lives outside the repo; FLOCK_SCHEDULE points at it when available.
const schedulePath = process.env.FLOCK_SCHEDULE;
const hasSchedule = !!schedulePath && existsSync(schedulePath);

describe("demo store", () => {
  it("serves 5 demo questions every day", async () => {
    const store = createMemoryStore();
    for (const date of ["2026-12-12", "2026-12-13", "2026-12-25", "2027-01-01"]) {
      expect(await store.questionsForDate(date)).toHaveLength(5);
    }
  });

  it.skipIf(!hasSchedule)("never shows a question from the real schedule", async () => {
    const days = JSON.parse(readFileSync(schedulePath ?? "", "utf8")) as ScheduledQuestion[][];
    const real = new Set(days.flat().map((q) => q.prompt));
    const store = createMemoryStore();
    for (const date of ["2026-12-12", "2026-12-13", "2026-12-25", "2027-01-01"]) {
      for (const q of await store.questionsForDate(date)) expect(real.has(q.prompt)).toBe(false);
    }
  });
});
