import { RATE_LIMIT } from "@/lib/game";
import { submitLateGuess } from "@/lib/server/game";
import { json, respond } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { clientIp, rateLimit } from "@/lib/server/rateLimit";
import { getStore } from "@/lib/server/store";

const tooFast = () => json({ error: "Easy there, little lamb. Try again in a minute.", code: "rate_limited" }, 429);

/** Play one question of a closed day late (#20). Signed-in players only; same limits as /api/guess. */
export async function POST(request: Request) {
  const { perIp, perPlayer } = RATE_LIMIT;
  if (!rateLimit(`ip:${clientIp(request.headers)}`, perIp.max, perIp.windowMs)) return tooFast();
  // Late play needs an account, so a browser with no player cookie can't have one.
  const playerId = await readPlayerId();
  if (!playerId) return json({ error: "Sign in to play past days.", code: "signed_out" }, 401);
  if (!rateLimit(`p:${playerId}`, perPlayer.max, perPlayer.windowMs)) return tooFast();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Expected a JSON body.", code: "invalid" }, 400);
  }
  if (typeof body !== "object" || body === null) {
    return json({ error: "Expected { questionId, value }.", code: "invalid" }, 400);
  }
  const { questionId, value } = body as Record<string, unknown>;
  return respond(await submitLateGuess(getStore(), playerId, questionId, value, new Date()));
}
