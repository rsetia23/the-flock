import { getReveal } from "@/lib/server/game";
import { json, respond } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/reveal/[questionId]">) {
  const { questionId } = await ctx.params;
  const playerId = await readPlayerId();
  if (!playerId) return json({ error: "No such question.", code: "not_found" }, 404);
  return respond(await getReveal(getStore(), playerId, questionId, new Date()));
}
