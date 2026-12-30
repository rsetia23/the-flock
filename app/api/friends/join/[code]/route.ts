import { FRIENDS } from "@/lib/game";
import { friendsPostBody } from "@/lib/server/friendRoutes";
import { acceptInvite, lookupInvite } from "@/lib/server/friends";
import { json, respond } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { clientIp, rateLimit } from "@/lib/server/rateLimit";
import { getStore } from "@/lib/server/store";

/** Invite links are guessable only by brute force: limit how fast anyone can try. */
const limited = (request: Request) => {
  const { perIp } = FRIENDS;
  return !rateLimit(`friends:${clientIp(request.headers)}`, perIp.max, perIp.windowMs);
};
const SLOW = () => json({ error: "Too many invite links from here. Try again in a few minutes.", code: "rate_limited" }, 429);

/** What this invite link leads to. The inviter's name only once you're signed in. */
export async function GET(request: Request, ctx: RouteContext<"/api/friends/join/[code]">) {
  if (limited(request)) return SLOW();
  const { code } = await ctx.params;
  return respond(await lookupInvite(getStore(), await readPlayerId(), code));
}

/** Accept the invite: { name } too if you haven't picked one. Both become friends at once. */
export async function POST(request: Request, ctx: RouteContext<"/api/friends/join/[code]">) {
  const body = await friendsPostBody(request);
  if (body instanceof Response) return body;
  if (limited(request)) return SLOW();
  const { code } = await ctx.params;
  return respond(await acceptInvite(getStore(), await readPlayerId(), code, body.name));
}
