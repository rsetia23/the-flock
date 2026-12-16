import { accountStatus } from "@/lib/server/accounts";
import { getAuthProvider } from "@/lib/server/auth";
import { json } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

/** { signedIn, email }: whether this browser's player has an account. */
export async function GET() {
  const provider = getAuthProvider();
  return json(await accountStatus(getStore(), await readPlayerId(), (id) => provider.email(id)));
}
