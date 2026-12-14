import { timingSafeEqual } from "node:crypto";
import { describeFinalize, finalizePastDays } from "@/lib/server/game";
import { json } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

export const maxDuration = 300;

const authorized = (request: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

/**
 * Locks every finished game day: final medians, final scores, final totals.
 * Vercel Cron calls this with GET and `Authorization: Bearer $CRON_SECRET`.
 * It's scheduled at 04:05 and 05:05 UTC (00:05 New York in EDT and EST);
 * whichever run lands after midnight does the work, the other is a no-op.
 */
async function finalize(request: Request) {
  if (!authorized(request)) return json({ error: "Unauthorized" }, 401);
  const finalized = await finalizePastDays(getStore(), new Date());
  // So each night's run shows up in the Vercel logs with what it locked.
  if (finalized.length === 0) console.log("[flock] finalize: nothing to do");
  for (const day of finalized) console.log(describeFinalize(day));
  return json({ finalized });
}

export const GET = finalize;
export const POST = finalize;
