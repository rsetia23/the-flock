import { json } from "@/lib/server/http";
import { startNewPlayer } from "@/lib/server/player";
import { sameOrigin } from "@/lib/server/signIn";

/**
 * Sign out: this browser becomes a brand-new anonymous player. The account's
 * days stay with the account, ready for the next sign-in.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Not allowed.", code: "invalid" }, 403);
  await startNewPlayer();
  return json({ ok: true });
}
