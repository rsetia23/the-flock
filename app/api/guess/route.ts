import { RATE_LIMIT } from "@/lib/game";
import { submitGuess } from "@/lib/server/game";
import { json, respond } from "@/lib/server/http";
import { ensurePlayerId, readPlayerId } from "@/lib/server/player";
import { clientIp, rateLimit } from "@/lib/server/rateLimit";
import { getStore } from "@/lib/server/store";

const tooFast = () => json({ error: "Easy there, little lamb. Try again in a minute.", code: "rate_limited" }, 429);

export async function POST(request: Request) {
  const { perIp, perPlayer } = RATE_LIMIT;
  if (!rateLimit(`ip:${clientIp(request.headers)}`, perIp.max, perIp.windowMs)) return tooFast();
  // A first-time player has no cookie yet, so only the IP limit applies to their first guess.
  const knownPlayer = await readPlayerId();
  if (knownPlayer && !rateLimit(`p:${knownPlayer}`, perPlayer.max, perPlayer.windowMs)) return tooFast();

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

  const playerId = await ensurePlayerId();
  return respond(await submitGuess(getStore(), playerId, questionId, value, new Date()));
}
