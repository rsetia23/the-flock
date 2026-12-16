import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { usingMemoryStore } from "./store";

/**
 * Who someone is, as far as signing in goes: a Supabase Auth user id. The
 * game never keeps a Supabase session; once the sign-in is checked, the
 * player cookie is all that's used (see lib/server/accounts.ts).
 */
export interface AuthProvider {
  /**
   * Where to send the browser to sign in, and a value to hold in a short-lived
   * cookie until it comes back (for Supabase: the PKCE verifier).
   */
  start(callbackUrl: string, devAs?: string): Promise<{ url: string; state: string }>;
  /** The signed-in auth user id from the callback, or null if sign-in failed or was cancelled. */
  finish(params: URLSearchParams, state: string): Promise<string | null>;
  email(authUserId: string): Promise<string | null>;
  deleteUser(authUserId: string): Promise<void>;
}

// ---------------------------------------------------------------- Supabase + Google

type Storage = Map<string, string>;

/**
 * A Supabase auth client for one sign-in, storing its PKCE verifier in `storage`
 * (which the caller keeps in a cookie between the two requests). The service
 * role key never leaves the server: the authorize URL carries no key.
 */
const authClient = (url: string, key: string, storage: Storage) =>
  createClient(url, key, {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (k) => storage.get(k) ?? null,
        setItem: (k, v) => void storage.set(k, v),
        removeItem: (k) => void storage.delete(k),
      },
    },
  });

const supabaseProvider = (url: string, key: string): AuthProvider => {
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;
  return {
    async start(callbackUrl) {
      const storage: Storage = new Map();
      const { data, error } = await authClient(url, key, storage).auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl, skipBrowserRedirect: true },
      });
      if (error || !data.url) throw new Error(`Supabase signInWithOAuth: ${error?.message ?? "no URL"}`);
      return { url: data.url, state: JSON.stringify([...storage]) };
    },

    async finish(params, state) {
      const code = params.get("code");
      if (!code) return null; // cancelled at Google, or an error from Supabase
      let entries: [string, string][];
      try {
        entries = JSON.parse(state) as [string, string][];
      } catch {
        return null;
      }
      const flowId = params.get("sb_flow_id");
      const { data, error } = await authClient(url, key, new Map(entries)).auth.exchangeCodeForSession(
        code,
        flowId ? { flowId } : undefined,
      );
      if (error || !data.user) return null;
      // The game doesn't use Supabase sessions: end this one right away.
      await admin.signOut(data.session.access_token).catch(() => undefined);
      return data.user.id;
    },

    async email(authUserId) {
      const { data, error } = await admin.getUserById(authUserId);
      return error ? null : (data.user?.email ?? null);
    },

    async deleteUser(authUserId) {
      const { error } = await admin.deleteUser(authUserId);
      if (error) throw new Error(`Supabase deleteUser: ${error.message}`);
    },
  };
};

// ---------------------------------------------------------------- dev stand-in

const DEV_EMAIL = /^[a-z0-9._+-]{1,40}@example\.com$/;

/** A stable fake auth user id for a dev email. */
const devUserId = (email: string) => {
  const h = createHash("sha256").update(email).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const devEmails = (globalThis as typeof globalThis & { __flockDevEmails?: Map<string, string> }).__flockDevEmails ??=
  new Map<string, string>();

/**
 * In-memory store only (local dev, demo, e2e): "signs in" as any
 * name@example.com without Google, so accounts can be tried and tested
 * locally. /auth/google?as=sam@example.com picks who; the default is you@example.com.
 */
const devProvider: AuthProvider = {
  async start(callbackUrl, devAs) {
    const email = devAs && DEV_EMAIL.test(devAs) ? devAs : "you@example.com";
    const url = new URL(callbackUrl);
    url.searchParams.set("dev", email);
    return { url: url.toString(), state: "dev" };
  },
  async finish(params, state) {
    const email = params.get("dev");
    if (state !== "dev" || !email || !DEV_EMAIL.test(email)) return null;
    const id = devUserId(email);
    devEmails.set(id, email);
    return id;
  },
  async email(authUserId) {
    return devEmails.get(authUserId) ?? null;
  },
  async deleteUser(authUserId) {
    devEmails.delete(authUserId);
  },
};

/** Google through Supabase, or the dev stand-in when the game runs on the in-memory store. */
export const getAuthProvider = (): AuthProvider => {
  if (usingMemoryStore()) return devProvider;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed for sign-in.");
  return supabaseProvider(url, key);
};
