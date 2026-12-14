import "server-only";

/**
 * Fixed-window rate limit per key (IP). In memory, so each server instance
 * counts separately: good enough to blunt scripted floods in v1. For a hard
 * global limit, add a Vercel WAF rate-limit rule on /api/guess.
 */
interface Window {
  count: number;
  resetAt: number;
}

const windows = new Map<string, Window>();

export const rateLimit = (key: string, max: number, windowMs: number, now = Date.now()): boolean => {
  if (windows.size > 10_000) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  }
  const w = windows.get(key);
  if (!w || w.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  w.count += 1;
  return w.count <= max;
};

export const clientIp = (headers: Headers): string =>
  headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
