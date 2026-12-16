import { RATE_LIMIT } from "@/lib/game";
import { getAuthProvider } from "@/lib/server/auth";
import { clientIp, rateLimit } from "@/lib/server/rateLimit";
import { savePendingSignIn, signInNext, withSignInResult } from "@/lib/server/signIn";

const NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

/**
 * Start "Sign in with Google": remember where to come back to, then send the
 * browser to Google (through Supabase). ?next=/history picks where to land.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = signInNext(url.searchParams.get("next"));
  const { signIn } = RATE_LIMIT;
  if (!rateLimit(`signin:${clientIp(request.headers)}`, signIn.max, signIn.windowMs)) {
    return new Response(null, { status: 303, headers: { Location: withSignInResult(next, "slow"), ...NO_STORE } });
  }
  const callback = new URL("/auth/callback", url.origin).toString();
  const { url: to, state } = await getAuthProvider().start(callback, url.searchParams.get("as") ?? undefined);
  await savePendingSignIn({ state, next });
  return new Response(null, { status: 303, headers: { Location: to, ...NO_STORE } });
}
