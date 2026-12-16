import { getPastDay } from "@/lib/server/game";
import { json, respond } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/history/[date]">) {
  const { date } = await ctx.params;
  const playerId = await readPlayerId();
  if (!playerId) return json({ error: "No such day in your history.", code: "not_found" }, 404);
  return respond(await getPastDay(getStore(), playerId, date, new Date()));
}
