import { friendsPostBody } from "@/lib/server/friendRoutes";
import { resetInvite } from "@/lib/server/friends";
import { respond, siteUrl } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

/** Replace your invite link: the old one stops working. Friends you have stay. */
export async function POST(request: Request) {
  const body = await friendsPostBody(request);
  if (body instanceof Response) return body;
  return respond(await resetInvite(getStore(), await readPlayerId(), siteUrl(request)));
}
