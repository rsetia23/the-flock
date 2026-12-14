import "server-only";
import type { Outcome } from "./game";

const NO_STORE = { "Cache-Control": "no-store" };

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: NO_STORE });

export const respond = <T>(outcome: Outcome<T>) =>
  outcome.ok ? json(outcome.data) : json(outcome.error, outcome.status);

/** Public URL for share text: configured site URL, else the request origin. */
export const siteUrl = (request: Request) =>
  process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
