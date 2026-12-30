import { getLateDay } from "@/lib/server/game";
import { json, respond } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

/** A closed day's questions, to play the ones you missed (#20). Signed-in players only. */
export async function GET(_request: Request, ctx: RouteContext<"/api/late/[date]">) {
  const { date } = await ctx.params;
  // No cookie means no account, so nothing to play: never mint a player here.
  const playerId = await readPlayerId();
  if (!playerId) return json({ error: "Sign in to play past days.", code: "signed_out" }, 401);
  return respond(await getLateDay(getStore(), playerId, date, new Date()));
}
