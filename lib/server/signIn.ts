import "server-only";
import { cookies } from "next/headers";
import { safeNextPath } from "./handoff";

/**
 * The short-lived cookie that carries a sign-in from /auth/google to
 * /auth/callback: the provider's PKCE state and where to go afterwards.
 * httpOnly and only sent to /auth; it is deleted as soon as the sign-in
 * finishes. SameSite=Lax still sends it on the top-level redirect back from Google.
 */
const SIGN_IN_COOKIE = "flock_signin";
const SIGN_IN_MAX_AGE = 10 * 60; // seconds

interface Pending {
  state: string;
  next: string;
}

/** Where to go after signing in: a path on this site, never back into the sign-in flow. */
export const signInNext = (raw: string | null): string => {
  const next = safeNextPath(raw);
  return next === "/auth" || next.startsWith("/auth/") ? "/" : next;
};

export const savePendingSignIn = async (pending: Pending) => {
  (await cookies()).set(SIGN_IN_COOKIE, Buffer.from(JSON.stringify(pending)).toString("base64url"), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/auth",
    maxAge: SIGN_IN_MAX_AGE,
  });
};

/** The pending sign-in, removed so it can't be used twice. Null if missing or garbled. */
export const takePendingSignIn = async (): Promise<Pending | null> => {
  const jar = await cookies();
  const raw = jar.get(SIGN_IN_COOKIE)?.value;
  jar.set(SIGN_IN_COOKIE, "", { path: "/auth", maxAge: 0 });
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<Pending>;
    if (typeof parsed.state !== "string" || typeof parsed.next !== "string") return null;
    return { state: parsed.state, next: signInNext(parsed.next) };
  } catch {
    return null;
  }
};

/** `next` with ?signin=<result>, so the page can say what happened. */
export const withSignInResult = (next: string, result: string): string => {
  const url = new URL(next, "https://flock.invalid");
  url.searchParams.set("signin", result);
  return `${url.pathname}${url.search}${url.hash}`;
};

/** A POST from this site's own pages (not a form on another site). */
export const sameOrigin = (request: Request): boolean => {
  const origin = request.headers.get("origin");
  return origin !== null && origin === new URL(request.url).origin;
};
