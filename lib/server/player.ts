import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { PLAYER_COOKIE, PLAYER_COOKIE_MAX_AGE, playerCookieValue, verifyPlayerCookie } from "./playerCookie";

/**
 * Anonymous player id, kept in a signed httpOnly cookie: "<uuid>.<hmac>".
 * The client can't read or forge it.
 */
export { verifyPlayerCookie };

export const readPlayerId = async (): Promise<string | null> =>
  verifyPlayerCookie((await cookies()).get(PLAYER_COOKIE)?.value);

const setPlayerCookie = async (id: string) => {
  (await cookies()).set(PLAYER_COOKIE, playerCookieValue(id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: PLAYER_COOKIE_MAX_AGE,
  });
};

/**
 * The player's id, minting a new one if there isn't a valid cookie. The cookie
 * is set again either way: browsers cap its lifetime at 400 days, so renewing it
 * on every visit keeps a regular player's id (streak, history) from expiring
 * 400 days after their first visit.
 */
export const ensurePlayerId = async (): Promise<string> => {
  const id = (await readPlayerId()) ?? randomUUID();
  await setPlayerCookie(id);
  return id;
};

/** Make `id` this browser's player (used by the domain handoff and by signing in). */
export const adoptPlayerId = setPlayerCookie;

/** Give this browser a brand-new anonymous player (signing out). */
export const startNewPlayer = async (): Promise<string> => {
  const id = randomUUID();
  await setPlayerCookie(id);
  return id;
};
