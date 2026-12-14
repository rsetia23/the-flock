import type { NextRequest } from "next/server";
import { isAdminAuthorized } from "@/lib/server/adminAuth";
import { createHandoffToken, handoffOrigin } from "@/lib/server/handoff";
import { PLAYER_COOKIE, playerSecret, verifyPlayerCookie } from "@/lib/server/playerCookie";

// Pages only: API calls from a tab still open on the old domain keep working,
// and static assets are never redirected.
export const config = { matcher: ["/((?!api/|_next/static|_next/image).*)"] };

const NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

/** On an old domain (HANDOFF_FROM_HOSTS), send the visitor to the new one, bringing their player id along. */
const handoff = (request: NextRequest): Response | null => {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const origin = handoffOrigin(
    request.headers.get("host"),
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.HANDOFF_FROM_HOSTS,
  );
  // Never redirect to the origin we're already on: that would loop.
  if (!origin || origin === request.nextUrl.origin) return null;

  const path = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const playerId = verifyPlayerCookie(request.cookies.get(PLAYER_COOKIE)?.value);
  const target = new URL(playerId ? "/migrate" : path, origin);
  if (playerId) {
    target.searchParams.set("t", createHandoffToken(playerId, playerSecret(), Date.now()));
    target.searchParams.set("next", path);
  }
  // Temporary and uncached: a cached redirect would skip the handoff later.
  return new Response(null, { status: 307, headers: { Location: target.toString(), ...NO_STORE } });
};

const adminGate = (request: NextRequest): Response | undefined => {
  if (isAdminAuthorized(request.headers.get("authorization"))) return;
  return new Response("Sign in to see the flock.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="The Flock admin", charset="UTF-8"', "Cache-Control": "no-store" },
  });
};

export function proxy(request: NextRequest) {
  const moved = handoff(request);
  if (moved) return moved;
  const { pathname } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return adminGate(request);
}
