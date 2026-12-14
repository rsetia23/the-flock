import { timingSafeEqual } from "node:crypto";

const ADMIN_USER = "flock";

/** Checks an HTTP Basic "Authorization" header against ADMIN_PASSWORD. No password set = no admin. */
export const isAdminAuthorized = (header: string | null): boolean => {
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 12 || !header?.startsWith("Basic ")) return false;
  const given = Buffer.from(Buffer.from(header.slice(6), "base64").toString("utf8"));
  const expected = Buffer.from(`${ADMIN_USER}:${password}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
};
