import { describe, expect, it } from "vitest";
import { FRIENDS, INVITE_CODE_LENGTH, addDays, startOfGameDate } from "@/lib/game";
import { completeSignIn, deleteAccountOf } from "./accounts";
import { acceptInvite, getFriends, lookupInvite, removeFriend, resetInvite, setFriendName } from "./friends";
import { finalizePastDays, getPastDay, getResults, getReveal, getToday, submitGuess } from "./game";
import { createMemoryStore } from "./store/memory";

// Shared in-memory store: these dates and ids are used by no other test.
const store = createMemoryStore();
const SITE = "https://flock.test";
const at = (date: string, hours: number) => new Date(startOfGameDate(date).getTime() + hours * 3_600_000);
let n = 0;
const uuid = () => `00000000-0000-4000-9000-${String(++n).padStart(12, "0")}`;
let c = 0;
/** Deterministic, distinct invite codes. */
const code = () => (++c).toString(31).replace(/./g, (d) => "23456789abcdefghjkmnpqrstuvwxyz"[parseInt(d, 31)]).padStart(INVITE_CODE_LENGTH, "2");
const codeOf = (url: string | null) => url?.split("/").pop() ?? "";

/** A signed-in player with a name. Returns the player id. */
const member = async (name?: string) => {
  const player = uuid();
  await completeSignIn(store, `auth-${player}`, player, uuid);
  if (name) expect((await setFriendName(store, player, name, SITE, code)).ok).toBe(true);
  return player;
};
const linkOf = async (player: string) => codeOf((await getFriends(store, player, SITE, code)).inviteUrl);
const befriend = async (a: string, b: string) => {
  const res = await acceptInvite(store, b, await linkOf(a), undefined);
  expect(res.ok).toBe(true);
};
const friendNames = async (player: string) => (await getFriends(store, player, SITE, code)).friends.map((f) => f.name);

describe("the friends page", () => {
  it("is empty when signed out", async () => {
    expect(await getFriends(store, uuid(), SITE)).toMatchObject({ signedIn: false, friends: [], inviteUrl: null });
    expect(await getFriends(store, null, SITE)).toMatchObject({ signedIn: false });
  });

  it("gives no invite link until you pick a name, then a stable one", async () => {
    const me = await member();
    expect(await getFriends(store, me, SITE, code)).toMatchObject({ signedIn: true, name: null, inviteUrl: null });
    const bad = await setFriendName(store, me, "   ", SITE, code);
    expect(bad.ok).toBe(false);
    const named = await setFriendName(store, me, "  Dolly  ", SITE, code);
    if (!named.ok) throw new Error("expected ok");
    expect(named.data.name).toBe("Dolly");
    expect(named.data.inviteUrl).toMatch(new RegExp(`^${SITE}/friends/join/[2-9a-z]{${INVITE_CODE_LENGTH}}$`));
    expect((await getFriends(store, me, SITE, code)).inviteUrl).toBe(named.data.inviteUrl);
  });

  it("can't be changed while signed out", async () => {
    expect(await setFriendName(store, uuid(), "Ghost", SITE)).toMatchObject({ ok: false, status: 401 });
    expect(await resetInvite(store, uuid(), SITE)).toMatchObject({ ok: false, status: 401 });
    expect(await removeFriend(store, uuid(), "x", SITE)).toMatchObject({ ok: false, status: 401 });
  });
});

describe("invite links", () => {
  it("hide the inviter's name until you sign in", async () => {
    const shaun = await member("Shaun");
    const res = await lookupInvite(store, uuid(), await linkOf(shaun));
    expect(res).toEqual({ ok: true, data: { status: "signed_out", inviter: null, needsName: false } });
  });

  it("are the same 404 for a malformed code and one nobody has", async () => {
    const malformed = await lookupInvite(store, null, "../../etc");
    const unknown = await lookupInvite(store, null, "z".repeat(INVITE_CODE_LENGTH));
    expect(malformed).toMatchObject({ ok: false, status: 404 });
    expect(unknown).toEqual(malformed);
  });

  it("make both people friends at once, asking the joiner for a name first", async () => {
    const shaun = await member("Shaun");
    const timmy = await member();
    const link = await linkOf(shaun);
    expect(await lookupInvite(store, timmy, link)).toEqual({
      ok: true,
      data: { status: "can_join", inviter: "Shaun", needsName: true },
    });
    expect(await acceptInvite(store, timmy, link, "")).toMatchObject({ ok: false, status: 400 });
    expect(await friendNames(timmy)).toEqual([]);
    expect(await acceptInvite(store, timmy, link, "Timmy")).toEqual({
      ok: true,
      data: { status: "friends", inviter: "Shaun", needsName: false },
    });
    expect(await friendNames(shaun)).toEqual(["Timmy"]);
    expect(await friendNames(timmy)).toEqual(["Shaun"]);
    // Opening it again is harmless.
    expect(await acceptInvite(store, timmy, link, undefined)).toMatchObject({ ok: true, data: { status: "friends" } });
    expect(await friendNames(shaun)).toEqual(["Timmy"]);
  });

  it("can't befriend yourself or be used while signed out", async () => {
    const me = await member("Solo");
    const link = await linkOf(me);
    expect(await lookupInvite(store, me, link)).toMatchObject({ ok: true, data: { status: "self" } });
    expect(await acceptInvite(store, me, link, undefined)).toMatchObject({ ok: false, status: 400 });
    expect(await acceptInvite(store, uuid(), link, "Stranger")).toMatchObject({ ok: false, status: 401 });
    expect(await friendNames(me)).toEqual([]);
  });

  it("stop working once reset, and friends you have stay", async () => {
    const owner = await member("Owner");
    const early = await member("Early");
    const old = await linkOf(owner);
    await befriend(owner, early);
    const reset = await resetInvite(store, owner, SITE, code);
    if (!reset.ok) throw new Error("expected ok");
    expect(codeOf(reset.data.inviteUrl)).not.toBe(old);
    expect(await lookupInvite(store, await member("Late"), old)).toMatchObject({ ok: false, status: 404 });
    expect(reset.data.friends.map((f) => f.name)).toEqual(["Early"]);
  });

  it(`stop at ${FRIENDS.max} friends, on either side`, async () => {
    const popular = await member("Popular");
    for (let i = 0; i < FRIENDS.max; i++) await befriend(popular, await member(`Fan ${i}`));
    const late = await member("Late fan");
    const link = await linkOf(popular);
    expect(await lookupInvite(store, late, link)).toMatchObject({ ok: true, data: { status: "their_full" } });
    expect(await acceptInvite(store, late, link, undefined)).toMatchObject({ ok: false, status: 409 });
    // And the full account can't join anyone else's flock either.
    const other = await member("Other");
    expect(await acceptInvite(store, popular, await linkOf(other), undefined)).toMatchObject({ ok: false, status: 409 });
  });
});

describe("removing friends", () => {
  it("removes the friendship for both, and only for friends", async () => {
    const a = await member("Ann");
    const b = await member("Bea");
    await befriend(a, b);
    const stranger = await member("Stranger");
    const [bea] = (await getFriends(store, a, SITE, code)).friends;
    expect(await removeFriend(store, stranger, bea.id, SITE)).toMatchObject({ ok: false, status: 404 });
    expect(await removeFriend(store, a, bea.id, SITE)).toMatchObject({ ok: true, data: { friends: [] } });
    expect(await friendNames(b)).toEqual([]);
  });

  it("happens when an account is deleted", async () => {
    const a = await member("Gone");
    const b = await member("Left");
    await befriend(a, b);
    await deleteAccountOf(store, a, async () => {});
    expect(await friendNames(b)).toEqual([]);
  });
});

describe("friends in the game, without spoilers", () => {
  const DAY = "2031-03-03";
  const noon = at(DAY, 12);

  it("shows a friend's guess only on questions you've answered", async () => {
    const me = await member("Me");
    const pal = await member("Pal");
    const stranger = await member("Stranger");
    await befriend(me, pal);
    const { questions } = await getToday(store, me, noon, SITE);
    const [q1, q2] = questions;
    expect((await submitGuess(store, pal, q1.id, 500, noon)).ok).toBe(true);
    expect((await submitGuess(store, pal, q2.id, 600, noon)).ok).toBe(true);
    expect((await submitGuess(store, stranger, q1.id, 700, noon)).ok).toBe(true);

    // Not answered yet: the reveal (and the friend's guess with it) is a 404.
    expect(await getReveal(store, me, q2.id, noon)).toMatchObject({ ok: false, status: 404 });

    const mine = await submitGuess(store, me, q1.id, 400, noon);
    if (!mine.ok) throw new Error("expected ok");
    expect(mine.data.friends).toEqual([{ name: "Pal", guess: 500, score: expect.any(Number) }]);
    const again = await getReveal(store, me, q1.id, noon);
    expect(again.ok && again.data.friends.map((f) => f.guess)).toEqual([500]);

    // The friend sees mine once they've answered too, and a stranger sees nobody's.
    const theirs = await getReveal(store, pal, q1.id, noon);
    expect(theirs.ok && theirs.data.friends.map((f) => [f.name, f.guess])).toEqual([["Me", 400]]);
    const strangers = await getReveal(store, stranger, q1.id, noon);
    expect(strangers.ok && strangers.data.friends).toEqual([]);
  });

  it("shows nothing to someone signed out", async () => {
    const anon = uuid();
    const { questions } = await getToday(store, anon, noon, SITE);
    const res = await submitGuess(store, anon, questions[0].id, 300, noon);
    expect(res.ok && res.data.friends).toEqual([]);
  });

  it("ranks friends on today's results, live, and skips friends who haven't played", async () => {
    const day = "2031-04-04";
    const t = at(day, 12);
    const me = await member("Me");
    const ace = await member("Ace");
    const slow = await member("Slow");
    const idle = await member("Idle");
    for (const f of [ace, slow, idle]) await befriend(me, f);
    const { questions } = await getToday(store, me, t, SITE);
    for (const q of questions) await submitGuess(store, ace, q.id, 1000, t);
    await submitGuess(store, slow, questions[0].id, 1000, t);
    for (const q of questions) await submitGuess(store, me, q.id, 1000, t);

    const res = await getResults(store, me, t, SITE);
    if (!res.ok) throw new Error("expected ok");
    const board = res.data.friends;
    expect(board?.friendCount).toBe(3);
    expect(board?.rows.map((r) => [r.name, r.you, r.finished, r.answered])).toEqual([
      ["You", true, true, 5],
      ["Ace", false, true, 5],
      ["Slow", false, false, 1],
    ]);
    // Same guesses, same live medians, same total and rank.
    expect(board?.rows[0].total).toBe(board?.rows[1].total);
    expect(board?.rows[0].rank).toBe(1);
    expect(board?.rows[1].rank).toBe(1);
    expect(board?.rows[2].rank).toBeNull();
  });

  it("has no leaderboard when signed out", async () => {
    const day = "2031-05-05";
    const t = at(day, 12);
    const anon = uuid();
    const { questions } = await getToday(store, anon, t, SITE);
    for (const q of questions) await submitGuess(store, anon, q.id, 1000, t);
    const res = await getResults(store, anon, t, SITE);
    expect(res.ok && res.data.friends).toBeNull();
  });

  it("shows friends on a past day, only for the questions you answered", async () => {
    const day = "2031-06-06";
    const t = at(day, 12);
    const me = await member("Me");
    const pal = await member("Pal");
    await befriend(me, pal);
    const { questions } = await getToday(store, me, t, SITE);
    for (const q of questions) await submitGuess(store, pal, q.id, 800, t);
    await submitGuess(store, me, questions[0].id, 900, t);
    await finalizePastDays(store, at(addDays(day, 1), 0.1));

    const past = await getPastDay(store, me, day, at(addDays(day, 1), 9));
    if (!past.ok) throw new Error("expected ok");
    expect(past.data.questions).toHaveLength(1);
    expect(past.data.questions[0].friends).toEqual([{ name: "Pal", guess: 800, score: expect.any(Number) }]);
    expect(past.data.unanswered).toEqual([2, 3, 4, 5]);
    // Nothing about the questions skipped, friends included.
    expect(JSON.stringify(past.data)).not.toContain(questions[1].prompt);
  });
});
