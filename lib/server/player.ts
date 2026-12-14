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

/** The player's id, minting and setting a new cookie if there isn't a valid one. */
export const ensurePlayerId = async (): Promise<string> => {
  const existing = await readPlayerId();
  if (existing) return existing;
  const id = randomUUID();
  await setPlayerCookie(id);
  return id;
};

/** Make `id` this browser's player (used by the domain handoff). */
export const adoptPlayerId = setPlayerCookie;
