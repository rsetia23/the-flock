import "server-only";
import { json } from "./http";
import { sameOrigin } from "./signIn";

/**
 * A same-origin JSON POST body for the friends routes, or the error response
 * to send instead. Changes only ever come from this site's own pages.
 */
export const friendsPostBody = async (request: Request): Promise<Record<string, unknown> | Response> => {
  if (!sameOrigin(request)) return json({ error: "Not allowed.", code: "invalid" }, 403);
  const body: unknown = await request.json().catch(() => ({}));
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
};
