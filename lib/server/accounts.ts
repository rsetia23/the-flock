import "server-only";
import { randomUUID } from "node:crypto";
import { planMerge, type MergeDay } from "@/lib/game";
import type { Store } from "./store";

/**
 * Optional accounts (#2). The player cookie stays the source of truth:
 * signing in only decides which player id this browser should be, and being
 * "signed in" just means the cookie's player has an account.
 */

export type SignInOutcome =
  /** First sign-in: the account took over this browser's player, history and all. */
  | "created"
  /** Back on a device that has nothing of its own to add. */
  | "signed_in"
  /** This device's own days were folded into the account. */
  | "merged";

const mergeDay = (r: { game_date: string; total: number; answered: number; locked: boolean }): MergeDay => ({
  date: r.game_date,
  total: r.total,
  answered: r.answered,
  locked: r.locked,
});

/**
 * After Google confirms who someone is: the player id this browser should use
 * from now on.
 *
 * - No account yet: create one for this browser's player, so its streak,
 *   history and today's game carry over. If that player already belongs to
 *   another account (someone else signed in here before), start fresh instead.
 * - Account exists, this browser is an anonymous player with days of its own:
 *   fold them in (planMerge) and switch to the account's player.
 * - Otherwise just switch to the account's player.
 */
export const completeSignIn = async (
  store: Store,
  authUserId: string,
  currentPlayer: string | null,
  newPlayerId: () => string = randomUUID,
): Promise<{ playerId: string; outcome: SignInOutcome }> => {
  const existing = await store.accountByAuthUser(authUserId);
  if (!existing) {
    const owner = currentPlayer ? await store.accountByPlayer(currentPlayer) : null;
    const playerId = currentPlayer && !owner ? currentPlayer : newPlayerId();
    const created = await store.createAccount({ auth_user_id: authUserId, player_id: playerId });
    if (created !== "taken") return { playerId, outcome: "created" };
    // Two sign-ins at once: whichever won, use it.
    const again = await store.accountByAuthUser(authUserId);
    if (again) return { playerId: again.player_id, outcome: "signed_in" };
    // The player was claimed by a different account in the meantime.
    const fresh = await store.createAccount({ auth_user_id: authUserId, player_id: newPlayerId() });
    if (fresh === "taken") throw new Error("Couldn't create the account");
    return { playerId: fresh.player_id, outcome: "created" };
  }

  if (currentPlayer && currentPlayer !== existing.player_id && !(await store.accountByPlayer(currentPlayer))) {
    const [mine, device] = await Promise.all([
      store.playerDailyResults(existing.player_id),
      store.playerDailyResults(currentPlayer),
    ]);
    const plan = planMerge(mine.map(mergeDay), device.map(mergeDay));
    if (plan.move.length > 0 || plan.swap.length > 0) {
      await store.mergePlayerDays(currentPlayer, existing.player_id, plan);
      return { playerId: existing.player_id, outcome: "merged" };
    }
  }
  return { playerId: existing.player_id, outcome: "signed_in" };
};

/** Whether this browser's player has an account, and its email (from Supabase, never stored by the game). */
export const accountStatus = async (
  store: Store,
  playerId: string | null,
  emailOf: (authUserId: string) => Promise<string | null>,
): Promise<{ signedIn: boolean; email: string | null }> => {
  const account = playerId ? await store.accountByPlayer(playerId) : null;
  if (!account) return { signedIn: false, email: null };
  return { signedIn: true, email: await emailOf(account.auth_user_id).catch(() => null) };
};

/**
 * Delete the account this browser is signed in to: the Supabase user (which
 * holds the email) and the link to the player. The days stay, as an anonymous
 * player's, and this browser keeps playing as that player. False if not signed in.
 */
export const deleteAccountOf = async (
  store: Store,
  playerId: string | null,
  deleteUser: (authUserId: string) => Promise<void>,
): Promise<boolean> => {
  const account = playerId ? await store.accountByPlayer(playerId) : null;
  if (!account) return false;
  await deleteUser(account.auth_user_id);
  await store.deleteAccount(account.id); // also removed by the database cascade; harmless twice
  return true;
};
