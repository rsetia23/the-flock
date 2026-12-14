import { safeNextPath, shouldAdopt, verifyHandoffToken, withMovedFlag } from "@/lib/server/handoff";
import { adoptPlayerId, readPlayerId } from "@/lib/server/player";
import { playerSecret } from "@/lib/server/playerCookie";
import { getStore } from "@/lib/server/store";

// Landing point of the old-domain redirect (see lib/server/handoff.ts):
// carry the player over, then send them on without the token in the URL.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get("next"));
  const incoming = verifyHandoffToken(url.searchParams.get("t"), playerSecret(), Date.now());

  if (incoming) {
    const current = await readPlayerId();
    if (current !== incoming) {
      const store = getStore();
      const daysPlayed = async (id: string | null) => (id ? (await store.playerDailyResults(id)).length : 0);
      const [currentDays, incomingDays] = await Promise.all([daysPlayed(current), daysPlayed(incoming)]);
      if (shouldAdopt(current, incoming, currentDays, incomingDays)) await adoptPlayerId(incoming);
    }
  }

  return new Response(null, {
    status: 303,
    headers: {
      Location: incoming ? withMovedFlag(next) : next,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
