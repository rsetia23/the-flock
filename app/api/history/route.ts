import type { HistoryResponse } from "@/lib/api-types";
import { gameDateOf } from "@/lib/game";
import { getHistory } from "@/lib/server/game";
import { json } from "@/lib/server/http";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

export async function GET() {
  // Reading history never mints a player: no cookie means no days yet.
  const playerId = await readPlayerId();
  if (!playerId) {
    const empty: HistoryResponse = {
      today: gameDateOf(new Date()),
      days: [],
      played: 0,
      average: null,
      best: null,
      streak: 0,
      longestStreak: 0,
      signedIn: false,
      playable: [],
    };
    return json(empty);
  }
  return json(await getHistory(getStore(), playerId, new Date()));
}
