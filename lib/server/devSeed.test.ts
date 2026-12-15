import { describe, expect, it } from "vitest";
import { LAUNCH_DATE, addDays, startOfGameDate } from "@/lib/game";
import { seedHistory } from "./devSeed";
import { getHistory } from "./game";
import { createMemoryStore } from "./store/memory";

describe("dev history seed", () => {
  it("leaves weeks of locked days and a live streak, through the real game code", async () => {
    const store = createMemoryStore();
    const now = new Date(startOfGameDate("2029-05-01").getTime() + 9 * 3_600_000);
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    const seeded = await seedHistory(store, "p-seed", now, 30, rand);
    const history = await getHistory(store, "p-seed", now);
    expect(history.days.map((d) => d.date)).toEqual([...seeded].reverse());
    expect(history.streak).toBeGreaterThanOrEqual(7);
    expect(history.days.every((d) => d.date < "2029-05-01")).toBe(true);
    expect(history.days.some((d) => d.topPercent !== null)).toBe(true);

    // Running it again changes nothing.
    await seedHistory(store, "p-seed", now, 30, rand);
    expect(await getHistory(store, "p-seed", now)).toEqual(history);
  });

  it("never plays a day before launch", async () => {
    const store = createMemoryStore();
    const now = new Date(startOfGameDate(addDays(LAUNCH_DATE, 3)).getTime() + 9 * 3_600_000);
    const seeded = await seedHistory(store, "p-seed-launch", now, 30);
    expect(seeded).toEqual([LAUNCH_DATE, addDays(LAUNCH_DATE, 1), addDays(LAUNCH_DATE, 2)]);
    const history = await getHistory(store, "p-seed-launch", now);
    expect(history.days.every((d) => d.puzzle >= 1)).toBe(true);
  });
});
