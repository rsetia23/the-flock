import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Admin sign-in: one password (ADMIN_PASSWORD) and a signed session cookie,
 * so a device stays signed in for 30 days. No password set = no admin.
 *
 * The cookie is "<expiry ms>.<hmac>", keyed by the password itself: changing
 * ADMIN_PASSWORD signs every device out. Kept free of next/headers so the
 * proxy, the sign-in route and the page can all use it.
 */
export const ADMIN_COOKIE = "flock_admin";
export const ADMIN_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
/** The sign-in form's username field, so password managers save the pair. */
export const ADMIN_USER = "flock";

const MIN_PASSWORD = 12;

const adminPassword = (password = process.env.ADMIN_PASSWORD): string | null =>
  password && password.length >= MIN_PASSWORD ? password : null;

const sameText = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

const sign = (password: string, expiresAt: number) =>
  createHmac("sha256", password).update(`flock-admin:${expiresAt}`).digest("base64url");

/** Whether a typed password is the admin password. */
export const checkAdminPassword = (given: string, password = process.env.ADMIN_PASSWORD): boolean => {
  const expected = adminPassword(password);
  return expected !== null && sameText(given, expected);
};

/** A new session cookie value, or null if no admin password is configured. */
export const adminSessionValue = (now = Date.now(), password = process.env.ADMIN_PASSWORD): string | null => {
  const key = adminPassword(password);
  if (!key) return null;
  const expiresAt = now + ADMIN_SESSION_MS;
  return `${expiresAt}.${sign(key, expiresAt)}`;
};

/** Whether a session cookie is genuine and unexpired. */
export const isAdminSession = (
  value: string | undefined,
  now = Date.now(),
  password = process.env.ADMIN_PASSWORD,
): boolean => {
  const key = adminPassword(password);
  if (!key || !value) return false;
  const m = /^(\d{13,})\.([\w-]+)$/.exec(value);
  if (!m) return false;
  const expiresAt = Number(m[1]);
  if (!(expiresAt > now) || expiresAt > now + ADMIN_SESSION_MS) return false;
  return sameText(m[2], sign(key, expiresAt));
};

/** Where to go after signing in: only admin pages, never another site. */
export const adminReturnPath = (next: unknown): string =>
  typeof next === "string" && /^\/admin(?:[/?]|$)/.test(next) && !next.startsWith("/admin/sign-in")
    ? next
    : "/admin";
