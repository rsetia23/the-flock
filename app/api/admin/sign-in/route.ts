import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MS,
  adminReturnPath,
  adminSessionValue,
  checkAdminPassword,
} from "@/lib/server/adminAuth";
import { clientIp, rateLimit } from "@/lib/server/rateLimit";

const ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

const NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

const back = (request: Request, path: string, cookie?: string) => {
  const headers = new Headers({ Location: new URL(path, request.url).toString(), ...NO_STORE });
  if (cookie) headers.append("Set-Cookie", cookie);
  // 303 so the browser follows with a GET.
  return new Response(null, { status: 303, headers });
};

/** The sign-in form posts here. Success sets a 30-day session cookie. */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const next = adminReturnPath(form?.get("next"));
  const retry = (error: string) =>
    back(request, `/admin/sign-in?error=${error}&next=${encodeURIComponent(next)}`);

  if (!rateLimit(`admin-sign-in:${clientIp(request.headers)}`, ATTEMPTS, WINDOW_MS)) return retry("slow");

  const password = form?.get("password");
  if (typeof password !== "string" || !checkAdminPassword(password)) return retry("wrong");

  const value = adminSessionValue();
  if (!value) return retry("wrong");
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  const secure = proto === "https" ? "; Secure" : "";
  // Path=/admin: the cookie only ever travels with admin pages.
  const cookie = `${ADMIN_COOKIE}=${value}; Path=/admin; Max-Age=${ADMIN_SESSION_MS / 1000}; HttpOnly; SameSite=Lax${secure}`;
  return back(request, next, cookie);
}
