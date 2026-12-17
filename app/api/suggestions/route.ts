import { SUGGESTION } from "@/lib/game";
import { json, respond } from "@/lib/server/http";
import { ensurePlayerId } from "@/lib/server/player";
import { clientIp, rateLimit } from "@/lib/server/rateLimit";
import { getStore } from "@/lib/server/store";
import { submitSuggestion } from "@/lib/server/suggestions";

/** Suggest a question: { text }. The per-player limit lives in submitSuggestion. */
export async function POST(request: Request) {
  const { perIp } = SUGGESTION;
  if (!rateLimit(`suggest:${clientIp(request.headers)}`, perIp.max, perIp.windowMs)) {
    return json({ error: "Lots of ideas from here lately. Try again later.", code: "rate_limited" }, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Expected a JSON body.", code: "invalid" }, 400);
  }
  if (typeof body !== "object" || body === null) return json({ error: "Expected { text }.", code: "invalid" }, 400);

  const playerId = await ensurePlayerId();
  return respond(await submitSuggestion(getStore(), playerId, (body as Record<string, unknown>).text, new Date()));
}
