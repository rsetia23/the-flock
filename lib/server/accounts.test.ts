import { describe, expect, it } from "vitest";
import { addDays, startOfGameDate } from "@/lib/game";
import { accountStatus, completeSignIn, deleteAccountOf } from "./accounts";
import { finalizePastDays, getHistory, getToday, submitGuess } from "./game";
import { createMemoryStore } from "./store/memory";

// Shared in-memory store: these dates and ids are used by no other test.
const store = createMemoryStore();
const at = (date: string, hours: number) => new Date(startOfGameDate(date).getTime() + hours * 3_600_000);
let n = 0;
const ids = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

/** Play a full day; the end-of-day job locks it once `lock` runs. */
const play = async (player: string, date: string, value: number) => {
  const { questions } = await getToday(store, player, at(date, 12), "https://x");
  for (const q of questions) expect((await submitGuess(store, player, q.id, value, at(date, 12))).ok).toBe(true);
};
const lock = (date: string) => finalizePastDays(store, at(addDays(date, 1), 0.1));
const playAndLock = async (player: string, date: string, value: number) => {
  await play(player, date, value);
  await lock(date);
};
const totals = async (player: string, now: Date) =>
  Object.fromEntries((await getHistory(store, player, now)).days.map((d) => [d.date, d.total]));

describe("first sign-in", () => {
  it("claims this browser's player, history and all", async () => {
    const phone = ids();
    await playAndLock(phone, "2029-01-01", 500);
    const res = await completeSignIn(store, "auth-claim", phone, ids);
    expect(res).toEqual({ playerId: phone, outcome: "created" });
    expect((await store.accountByPlayer(phone))?.auth_user_id).toBe("auth-claim");
    expect((await getHistory(store, phone, at("2029-01-02", 9))).days).toHaveLength(1);
  });

  it("starts a new player for a browser with no cookie", async () => {
    const res = await completeSignIn(store, "auth-fresh", null, () => "11111111-1111-4111-8111-111111111111");
    expect(res).toEqual({ playerId: "11111111-1111-4111-8111-111111111111", outcome: "created" });
  });

  it("never takes over a player that belongs to someone else's account", async () => {
    const shared = ids();
    await completeSignIn(store, "auth-owner", shared, ids);
    const res = await completeSignIn(store, "auth-guest", shared, () => "22222222-2222-4222-8222-222222222222");
    expect(res.playerId).toBe("22222222-2222-4222-8222-222222222222");
    expect((await store.accountByPlayer(shared))?.auth_user_id).toBe("auth-owner");
  });
});

describe("signing in on another device", () => {
  it("folds the device's days in, keeps the better day, and leaves every guess in the crowd", async () => {
    const phone = ids();
    const laptop = ids();
    await playAndLock(phone, "2029-02-01", 500);
    await play(phone, "2029-02-02", 1); // a poor day
    await play(laptop, "2029-02-02", 500); // the same day on the laptop, better
    await lock("2029-02-02");
    await completeSignIn(store, "auth-merge", phone, ids);
    await playAndLock(laptop, "2029-02-03", 500); // only on the laptop
    const day2 = (await getToday(store, laptop, at("2029-02-02", 12), "https://x")).questions.map((q) => q.id);
    const crowdBefore = await store.guessCounts(day2);
    const [phoneDay2, laptopDay2] = [(await totals(phone, at("2029-02-04", 9)))["2029-02-02"], (await totals(laptop, at("2029-02-04", 9)))["2029-02-02"]];
    expect(laptopDay2).toBeGreaterThan(phoneDay2);

    const res = await completeSignIn(store, "auth-merge", laptop, ids);
    expect(res).toEqual({ playerId: phone, outcome: "merged" });
    const now = at("2029-02-04", 9);
    expect(await totals(phone, now)).toMatchObject({ "2029-02-02": laptopDay2, "2029-02-03": expect.any(Number) });
    expect(Object.keys(await totals(phone, now))).toEqual(["2029-02-03", "2029-02-02", "2029-02-01"]);
    // The laptop's player keeps the phone's weaker day 2: nothing was deleted.
    expect(await totals(laptop, now)).toEqual({ "2029-02-02": phoneDay2 });
    expect(await store.guessCounts(day2)).toEqual(crowdBefore);
    expect((await getHistory(store, phone, now)).streak).toBe(3);
  });

  it("just switches when the device has nothing to add", async () => {
    const phone = ids();
    await playAndLock(phone, "2029-03-01", 500);
    await completeSignIn(store, "auth-switch", phone, ids);
    const res = await completeSignIn(store, "auth-switch", ids(), ids);
    expect(res).toEqual({ playerId: phone, outcome: "signed_in" });
    expect(await completeSignIn(store, "auth-switch", phone, ids)).toEqual({ playerId: phone, outcome: "signed_in" });
  });

  it("doesn't merge in a player that belongs to another account", async () => {
    const mine = ids();
    const theirs = ids();
    await completeSignIn(store, "auth-a", mine, ids);
    await playAndLock(theirs, "2029-04-01", 500);
    await completeSignIn(store, "auth-b", theirs, ids);
    expect(await completeSignIn(store, "auth-a", theirs, ids)).toEqual({ playerId: mine, outcome: "signed_in" });
    expect(await totals(mine, at("2029-04-02", 9))).toEqual({});
  });
});

describe("account status and deleting", () => {
  it("is signed in only while the player has an account; deleting keeps the days", async () => {
    const phone = ids();
    await playAndLock(phone, "2029-05-01", 500);
    const emailOf = async (id: string) => (id === "auth-del" ? "sam@example.com" : null);
    expect(await accountStatus(store, phone, emailOf)).toEqual({ signedIn: false, email: null });
    await completeSignIn(store, "auth-del", phone, ids);
    expect(await accountStatus(store, phone, emailOf)).toEqual({ signedIn: true, email: "sam@example.com" });

    const deleted: string[] = [];
    expect(await deleteAccountOf(store, phone, async (id) => void deleted.push(id))).toBe(true);
    expect(deleted).toEqual(["auth-del"]);
    expect(await accountStatus(store, phone, emailOf)).toEqual({ signedIn: false, email: null });
    expect((await getHistory(store, phone, at("2029-05-02", 9))).days).toHaveLength(1);
    expect(await deleteAccountOf(store, phone, async () => {})).toBe(false);
    expect(await accountStatus(store, null, emailOf)).toEqual({ signedIn: false, email: null });
  });
});
