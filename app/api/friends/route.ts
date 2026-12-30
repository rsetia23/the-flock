import { getFriends } from "@/lib/server/friends";
import { json, siteUrl } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

/** The friends page: your name, invite link and friends. Signed out: { signedIn: false }. */
export async function GET(request: Request) {
  return json(await getFriends(getStore(), await readPlayerId(), siteUrl(request)));
}
