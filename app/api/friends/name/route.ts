import { friendsPostBody } from "@/lib/server/friendRoutes";
import { setFriendName } from "@/lib/server/friends";
import { respond, siteUrl } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

/** Pick or change the name your friends see: { name }. */
export async function POST(request: Request) {
  const body = await friendsPostBody(request);
  if (body instanceof Response) return body;
  return respond(await setFriendName(getStore(), await readPlayerId(), body.name, siteUrl(request)));
}
