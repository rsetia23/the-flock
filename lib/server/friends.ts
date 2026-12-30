import "server-only";
import { randomInt } from "node:crypto";
import { FRIENDS, INVITE_CODE_LENGTH, inviteCodeFrom, isInviteCode, validateDisplayName } from "@/lib/game";
import type { ApiError, FriendInviteResponse, FriendsResponse } from "@/lib/api-types";
import type { Outcome } from "./game";
import type { Account, Guess, Store } from "./store";

/**
 * Friends (#12). A friend is only ever someone who opened your invite link
 * while signed in: there is no search. Friendships belong to accounts, so
 * they follow a player across devices and vanish with a deleted account.
 */

const err = (status: number, code: ApiError["code"], error: string): Outcome<never> => ({
  ok: false,
  status,
  error: { error, code },
});
const SIGNED_OUT = () => err(401, "signed_out", "Sign in to add friends.");
const NO_INVITE = () => err(404, "not_found", "That invite link doesn't work. Ask for a new one.");

/** A random invite code. Swappable in tests. */
export const randomInviteCode = (): string =>
  inviteCodeFrom(Array.from({ length: INVITE_CODE_LENGTH }, () => randomInt(1 << 30) / (1 << 30)));

/** The name shown for a friend who somehow has none (names are required to invite or join). */
const nameOf = (a: Account) => a.display_name ?? "A friend";

export interface FriendCircle {
  me: Account;
  friends: Account[];
}

/** This player's account and its friends' accounts. Null when signed out. */
export const circleOf = async (store: Store, playerId: string): Promise<FriendCircle | null> => {
  const me = await store.accountByPlayer(playerId);
  if (!me) return null;
  const ids = await store.friendIds(me.id);
  return { me, friends: ids.length > 0 ? await store.accountsByIds(ids) : [] };
};

export interface FriendGuessRow {
  name: string;
  guess: Guess;
}

/**
 * Friends' guesses on these questions, by question id. Callers must pass only
 * questions this player has answered: a friend's guess hints at the crowd.
 */
export const friendGuesses = async (
  store: Store,
  playerId: string,
  questionIds: readonly string[],
): Promise<Map<string, FriendGuessRow[]>> => {
  const byQuestion = new Map<string, FriendGuessRow[]>();
  if (questionIds.length === 0) return byQuestion;
  const circle = await circleOf(store, playerId);
  if (!circle || circle.friends.length === 0) return byQuestion;
  const names = new Map(circle.friends.map((f) => [f.player_id, nameOf(f)]));
  const guesses = await store.guessesForPlayers([...names.keys()], questionIds);
  for (const guess of guesses) {
    const rows = byQuestion.get(guess.question_id) ?? [];
    rows.push({ name: names.get(guess.player_id) ?? "A friend", guess });
    byQuestion.set(guess.question_id, rows);
  }
  for (const rows of byQuestion.values()) rows.sort((a, b) => a.name.localeCompare(b.name));
  return byQuestion;
};

const inviteUrlOf = (siteUrl: string, code: string) => `${siteUrl.replace(/\/+$/, "")}/friends/join/${code}`;

/**
 * This account's invite code, making one if it has none (or a new one when
 * `reset`). Compare-and-set, so two tabs agree on one code.
 */
const ensureInviteCode = async (
  store: Store,
  account: Account,
  reset: boolean,
  newCode: () => string,
): Promise<string> => {
  if (account.invite_code && !reset) return account.invite_code;
  let previous = account.invite_code;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    if (await store.setInviteCode(account.id, code, previous)) return code;
    const fresh = await store.accountByPlayer(account.player_id);
    if (!fresh) throw new Error("Account vanished while making an invite code");
    // Another tab made or reset the link meanwhile: use that one.
    if (fresh.invite_code && fresh.invite_code !== previous) return fresh.invite_code;
    // Otherwise the new code was already someone else's (almost never): try another.
    previous = fresh.invite_code;
  }
  throw new Error("Couldn't make an invite code");
};

const friendsPage = async (
  store: Store,
  circle: FriendCircle,
  siteUrl: string,
  options: { reset?: boolean; newCode?: () => string } = {},
): Promise<FriendsResponse> => {
  const { me, friends } = circle;
  // No link until you've picked a name: whoever opens it is about to see it.
  const code = me.display_name
    ? await ensureInviteCode(store, me, options.reset ?? false, options.newCode ?? randomInviteCode)
    : null;
  return {
    signedIn: true,
    name: me.display_name,
    inviteUrl: code ? inviteUrlOf(siteUrl, code) : null,
    friends: friends.map((f) => ({ id: f.id, name: nameOf(f) })).sort((a, b) => a.name.localeCompare(b.name)),
    max: FRIENDS.max,
  };
};

const signedOutPage = (): FriendsResponse => ({ signedIn: false, name: null, inviteUrl: null, friends: [], max: FRIENDS.max });

/** The friends page: your name, your invite link and your friends. */
export const getFriends = async (
  store: Store,
  playerId: string | null,
  siteUrl: string,
  newCode: () => string = randomInviteCode,
): Promise<FriendsResponse> => {
  const circle = playerId ? await circleOf(store, playerId) : null;
  return circle ? friendsPage(store, circle, siteUrl, { newCode }) : signedOutPage();
};

/** Pick or change the name your friends see. */
export const setFriendName = async (
  store: Store,
  playerId: string | null,
  rawName: unknown,
  siteUrl: string,
  newCode: () => string = randomInviteCode,
): Promise<Outcome<FriendsResponse>> => {
  const circle = playerId ? await circleOf(store, playerId) : null;
  if (!circle) return SIGNED_OUT();
  const name = validateDisplayName(rawName);
  if (!name.ok) return err(400, "invalid", name.error);
  await store.setDisplayName(circle.me.id, name.value);
  const me = { ...circle.me, display_name: name.value };
  return { ok: true, data: await friendsPage(store, { ...circle, me }, siteUrl, { newCode }) };
};

/** A new invite link: the old one stops working. Friends you already have stay. */
export const resetInvite = async (
  store: Store,
  playerId: string | null,
  siteUrl: string,
  newCode: () => string = randomInviteCode,
): Promise<Outcome<FriendsResponse>> => {
  const circle = playerId ? await circleOf(store, playerId) : null;
  if (!circle) return SIGNED_OUT();
  if (!circle.me.display_name) return err(400, "invalid", "Pick a name first.");
  return { ok: true, data: await friendsPage(store, circle, siteUrl, { reset: true, newCode }) };
};

/** Remove a friend, for both of you. Removing someone who isn't a friend changes nothing. */
export const removeFriend = async (
  store: Store,
  playerId: string | null,
  friendId: unknown,
  siteUrl: string,
): Promise<Outcome<FriendsResponse>> => {
  const circle = playerId ? await circleOf(store, playerId) : null;
  if (!circle) return SIGNED_OUT();
  const friend = circle.friends.find((f) => f.id === friendId);
  if (!friend) return err(404, "not_found", "That sheep isn't one of your friends.");
  await store.removeFriendship(circle.me.id, friend.id);
  const friends = circle.friends.filter((f) => f.id !== friend.id);
  return { ok: true, data: await friendsPage(store, { ...circle, friends }, siteUrl) };
};

type InviteCheck =
  | { kind: "missing" }
  | { kind: "signed_out" }
  | { kind: "ready"; inviter: Account; me: Account; response: FriendInviteResponse };

const checkInvite = async (store: Store, playerId: string | null, code: unknown): Promise<InviteCheck> => {
  if (!isInviteCode(code)) return { kind: "missing" };
  const inviter = await store.accountByInviteCode(code);
  if (!inviter) return { kind: "missing" };
  const me = playerId ? await store.accountByPlayer(playerId) : null;
  if (!me) return { kind: "signed_out" };
  const respond = (status: FriendInviteResponse["status"]): InviteCheck => ({
    kind: "ready",
    inviter,
    me,
    response: { status, inviter: nameOf(inviter), needsName: !me.display_name },
  });
  if (inviter.id === me.id) return respond("self");
  const [mine, theirs] = await Promise.all([store.friendIds(me.id), store.friendIds(inviter.id)]);
  if (mine.includes(inviter.id)) return respond("friends");
  if (mine.length >= FRIENDS.max) return respond("full");
  if (theirs.length >= FRIENDS.max) return respond("their_full");
  return respond("can_join");
};

/** What an invite link leads to, without changing anything. */
export const lookupInvite = async (
  store: Store,
  playerId: string | null,
  code: unknown,
): Promise<Outcome<FriendInviteResponse>> => {
  const check = await checkInvite(store, playerId, code);
  if (check.kind === "missing") return NO_INVITE();
  if (check.kind === "signed_out") return { ok: true, data: { status: "signed_out", inviter: null, needsName: false } };
  return { ok: true, data: check.response };
};

/**
 * Accept an invite: both become friends at once. If you haven't picked a
 * name, `rawName` sets it first (friends need one to see who you are).
 */
export const acceptInvite = async (
  store: Store,
  playerId: string | null,
  code: unknown,
  rawName: unknown,
): Promise<Outcome<FriendInviteResponse>> => {
  const check = await checkInvite(store, playerId, code);
  if (check.kind === "missing") return NO_INVITE();
  if (check.kind === "signed_out") return SIGNED_OUT();
  const { response, me, inviter } = check;
  if (response.status === "self") return err(400, "invalid", "That's your own link. Send it to a friend.");
  if (response.status === "full") return err(409, "full", `You already have ${FRIENDS.max} friends. Remove one to add another.`);
  if (response.status === "their_full") return err(409, "full", `They already have ${FRIENDS.max} friends.`);
  if (response.status === "can_join") {
    if (response.needsName) {
      const name = validateDisplayName(rawName);
      if (!name.ok) return err(400, "invalid", name.error);
      await store.setDisplayName(me.id, name.value);
    }
    await store.addFriendship(me.id, inviter.id);
  }
  return { ok: true, data: { ...response, status: "friends", needsName: false } };
};
