import { deleteAccountOf } from "@/lib/server/accounts";
import { getAuthProvider } from "@/lib/server/auth";
import { json } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { sameOrigin } from "@/lib/server/signIn";
import { getStore } from "@/lib/server/store";

/**
 * Delete this browser's account: the Supabase user (with the email) and its
 * link to the player. The days stay as an anonymous player's, on this device.
 * Body: { "confirm": "delete" }.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Not allowed.", code: "invalid" }, 403);
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || (body as Record<string, unknown>).confirm !== "delete") {
    return json({ error: 'Send { "confirm": "delete" }.', code: "invalid" }, 400);
  }
  const provider = getAuthProvider();
  const deleted = await deleteAccountOf(getStore(), await readPlayerId(), (id) => provider.deleteUser(id));
  if (!deleted) return json({ error: "You're not signed in.", code: "not_found" }, 404);
  return json({ ok: true });
}
