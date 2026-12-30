import { seedHistory } from "@/lib/server/devSeed";
import { json } from "@/lib/server/http";
import { ensurePlayerId } from "@/lib/server/player";
import { getStore, usingMemoryStore } from "@/lib/server/store";

const DEFAULT_DAYS = 30;
const MAX_DAYS = 90;

/** "10,12" → [10, 12]: days counted back from today. */
const backs = (raw: string | null): number[] =>
  (raw ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_DAYS);

/**
 * Fills this browser's history with past days, for trying the history page
 * locally. Only on the in-memory store (dev, demo, e2e): on the real database
 * it doesn't exist. Visit /api/dev/seed-history?days=30 and it sends you to /history.
 * &skip=10,12 and &half=9 pin those days (counted back from today) as missed or half played.
 */
export async function GET(request: Request) {
  if (!usingMemoryStore()) return json({ error: "No such page.", code: "not_found" }, 404);
  const url = new URL(request.url);
  const asked = Number(url.searchParams.get("days") ?? DEFAULT_DAYS);
  const days = Number.isInteger(asked) ? Math.min(MAX_DAYS, Math.max(1, asked)) : DEFAULT_DAYS;
  await seedHistory(getStore(), await ensurePlayerId(), new Date(), days, Math.random, {
    skip: backs(url.searchParams.get("skip")),
    half: backs(url.searchParams.get("half")),
  });
  return new Response(null, { status: 303, headers: { Location: "/history", "Cache-Control": "no-store" } });
}
