import { friendsPostBody } from "@/lib/server/friendRoutes";
import { removeFriend } from "@/lib/server/friends";
import { respond, siteUrl } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

/** Remove a friend, for both of you: { id }. */
export async function POST(request: Request) {
  const body = await friendsPostBody(request);
  if (body instanceof Response) return body;
  return respond(await removeFriend(getStore(), await readPlayerId(), body.id, siteUrl(request)));
}
