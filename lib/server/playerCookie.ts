import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signing for the anonymous player cookie: "<uuid>.<hmac>". Kept apart from
 * player.ts (which needs next/headers) so the proxy can verify cookies too.
 */
export const PLAYER_COOKIE = "median_pid";
export const PLAYER_COOKIE_MAX_AGE = 400 * 24 * 60 * 60; // browsers cap cookie lifetime at 400 days
export const PLAYER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const playerSecret = (): string => {
  const s = process.env.PLAYER_COOKIE_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("PLAYER_COOKIE_SECRET must be set (32+ characters) in production.");
  }
  return "median-dev-only-insecure-cookie-secret";
};

const sign = (id: string) => createHmac("sha256", playerSecret()).update(id).digest("base64url");

export const playerCookieValue = (id: string) => `${id}.${sign(id)}`;

export const verifyPlayerCookie = (value: string | undefined): string | null => {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  const id = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  if (dot < 0 || !PLAYER_ID.test(id)) return null;
  const expected = Buffer.from(sign(id));
  const given = Buffer.from(sig);
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
};
