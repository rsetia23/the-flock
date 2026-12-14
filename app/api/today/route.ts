import { getStreak, getToday } from "@/lib/server/game";
import { moveNotice } from "@/lib/server/handoff";
import { json, siteUrl } from "@/lib/server/http";
import { ensurePlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

export async function GET(request: Request) {
  const playerId = await ensurePlayerId();
  const store = getStore();
  const now = new Date();
  const today = await getToday(store, playerId, now, siteUrl(request));
  const move = moveNotice(now, {
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    fromHosts: process.env.HANDOFF_FROM_HOSTS,
    until: process.env.MOVE_NOTICE_UNTIL,
  });
  // The streak lookup only runs while the move notice is showing.
  if (!move) return json(today);
  return json({ ...today, move: { ...move, streak: await getStreak(store, playerId, now) } });
}
