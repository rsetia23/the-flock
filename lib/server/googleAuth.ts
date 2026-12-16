import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * "Sign in with Google" straight with Google (OAuth 2 authorization code flow
 * with PKCE, state and nonce), so Google's screen names this site instead of
 * the Supabase project. The ID token Google returns is then handed to Supabase
 * (signInWithIdToken), which checks it again and keeps the user.
 *
 * Pure apart from `fetch`, which is passed in so this can be tested.
 */

export const GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

export interface GoogleClient {
  clientId: string;
  clientSecret: string;
}

/** What the sign-in cookie holds between /auth/google and /auth/callback. */
interface Pending {
  state: string;
  verifier: string;
  nonce: string; // raw; Google gets its SHA-256
  redirectUri: string;
}

const random = () => randomBytes(32).toString("base64url");
const sha256 = (s: string) => createHash("sha256").update(s);

export const googleStart = (client: GoogleClient, redirectUri: string): { url: string; state: string } => {
  const pending: Pending = { state: random(), verifier: random(), nonce: random(), redirectUri };
  const url = new URL(GOOGLE_AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: pending.state,
    code_challenge: sha256(pending.verifier).digest("base64url"),
    code_challenge_method: "S256",
    // Supabase compares the token's nonce with the SHA-256 (hex) of the raw nonce.
    nonce: sha256(pending.nonce).digest("hex"),
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), state: JSON.stringify(pending) };
};

const parsePending = (raw: string): Pending | null => {
  try {
    const p = JSON.parse(raw) as Partial<Pending>;
    return typeof p.state === "string" &&
      typeof p.verifier === "string" &&
      typeof p.nonce === "string" &&
      typeof p.redirectUri === "string"
      ? (p as Pending)
      : null;
  } catch {
    return null;
  }
};

const sameString = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export interface GoogleTokens {
  idToken: string;
  accessToken: string;
  /** The raw nonce, for Supabase to check against the ID token. */
  nonce: string;
}

/**
 * Checks the callback (state), trades the code for Google's tokens (with the
 * PKCE verifier and client secret). Null if cancelled, tampered with or refused.
 */
export const googleFinish = async (
  client: GoogleClient,
  params: URLSearchParams,
  rawPending: string,
  fetchFn: typeof fetch = fetch,
): Promise<GoogleTokens | null> => {
  const pending = parsePending(rawPending);
  const code = params.get("code");
  const state = params.get("state");
  if (!pending || !code || !state || !sameString(state, pending.state)) return null;

  const res = await fetchFn(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: client.clientId,
      client_secret: client.clientSecret,
      redirect_uri: pending.redirectUri,
      code_verifier: pending.verifier,
    }).toString(),
  });
  if (!res.ok) {
    console.error("[flock] Google token exchange refused", res.status);
    return null;
  }
  const body = (await res.json()) as { id_token?: unknown; access_token?: unknown };
  if (typeof body.id_token !== "string" || typeof body.access_token !== "string") return null;
  return { idToken: body.id_token, accessToken: body.access_token, nonce: pending.nonce };
};
