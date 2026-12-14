import { getResults } from "@/lib/server/game";
import { json, respond, siteUrl } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

export async function GET(request: Request) {
  const playerId = await readPlayerId();
  if (!playerId) return json({ error: "Finish today's pastures first.", code: "unfinished" }, 409);
  return respond(await getResults(getStore(), playerId, new Date(), siteUrl(request)));
}
