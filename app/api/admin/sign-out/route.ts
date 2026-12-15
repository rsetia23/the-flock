import { ADMIN_COOKIE } from "@/lib/server/adminAuth";

/** Signs this device out of the admin page. */
export async function POST(request: Request) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: new URL("/admin/sign-in", request.url).toString(),
      "Set-Cookie": `${ADMIN_COOKIE}=; Path=/admin; Max-Age=0; HttpOnly; SameSite=Lax`,
      "Cache-Control": "no-store",
    },
  });
}
