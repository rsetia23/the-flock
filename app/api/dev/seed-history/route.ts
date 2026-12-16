import { seedHistory } from "@/lib/server/devSeed";
import { json } from "@/lib/server/http";
import { ensurePlayerId } from "@/lib/server/player";
import { getStore, usingMemoryStore } from "@/lib/server/store";

const DEFAULT_DAYS = 30;
const MAX_DAYS = 90;

/**
 * Fills this browser's history with past days, for trying the history page
 * locally. Only on the in-memory store (dev, demo, e2e): on the real database
 * it doesn't exist. Visit /api/dev/seed-history?days=30 and it sends you to /history.
 */
export async function GET(request: Request) {
  if (!usingMemoryStore()) return json({ error: "No such page.", code: "not_found" }, 404);
  const asked = Number(new URL(request.url).searchParams.get("days") ?? DEFAULT_DAYS);
  const days = Number.isInteger(asked) ? Math.min(MAX_DAYS, Math.max(1, asked)) : DEFAULT_DAYS;
  await seedHistory(getStore(), await ensurePlayerId(), new Date(), days);
  return new Response(null, { status: 303, headers: { Location: "/history", "Cache-Control": "no-store" } });
}
