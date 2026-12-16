import { RATE_LIMIT } from "@/lib/game";
import { completeSignIn } from "@/lib/server/accounts";
import { getAuthProvider } from "@/lib/server/auth";
import { adoptPlayerId, readPlayerId } from "@/lib/server/player";
import { clientIp, rateLimit } from "@/lib/server/rateLimit";
import { takePendingSignIn, withSignInResult } from "@/lib/server/signIn";
import { getStore } from "@/lib/server/store";

const NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const back = (location: string) => new Response(null, { status: 303, headers: { Location: location, ...NO_STORE } });

/**
 * Where Google (through Supabase) sends the browser back. Checks the sign-in,
 * links or switches this browser's player (lib/server/accounts.ts), then goes
 * back to where the sign-in started, with ?signin=<what happened>.
 */
export async function GET(request: Request) {
  const pending = await takePendingSignIn();
  const next = pending?.next ?? "/history";
  const { signIn } = RATE_LIMIT;
  if (!rateLimit(`signin:${clientIp(request.headers)}`, signIn.max, signIn.windowMs)) return back(withSignInResult(next, "slow"));
  if (!pending) return back(withSignInResult(next, "expired"));

  const params = new URL(request.url).searchParams;
  let authUserId: string | null;
  try {
    authUserId = await getAuthProvider().finish(params, pending.state);
  } catch (e) {
    console.error("[flock] sign-in check failed", e);
    authUserId = null;
  }
  if (!authUserId) return back(withSignInResult(next, params.has("error") ? "cancelled" : "failed"));

  try {
    const { playerId, outcome } = await completeSignIn(getStore(), authUserId, await readPlayerId());
    await adoptPlayerId(playerId);
    return back(withSignInResult(next, outcome));
  } catch (e) {
    // e.g. a guess landed on this device mid-merge: nothing changed, so trying again is safe.
    console.error("[flock] completing sign-in failed", e);
    return back(withSignInResult(next, "failed"));
  }
}
