import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { MoveNotice } from "@/lib/api-types";
import { PLAYER_ID } from "./playerCookie";

/**
 * Moving The Flock to a new domain without losing streaks.
 *
 * The player cookie belongs to the old host, so a plain redirect would land
 * every returning player on the new host as a stranger. Instead the old host
 * reads the cookie and redirects to /migrate on the new host with a short-lived
 * signed token naming the player; /migrate checks it and sets the same id there.
 *
 * Tokens travel in a URL, and so land in request logs and browser history.
 * They are encrypted (AES-256-GCM), so they show no player id or expiry and
 * can't be altered, and they expire fast. The key is derived from the cookie
 * secret for this purpose only, so a cookie can never pass as a token.
 */
export const HANDOFF_TTL_MS = 60_000;
const SKEW_MS = 5_000;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const AAD = Buffer.from("flock-handoff-v1");

const key = (secret: string) => Buffer.from(hkdfSync("sha256", secret, "", "flock-handoff-v1", 32));

export const createHandoffToken = (playerId: string, secret: string, now: number): string => {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv).setAAD(AAD);
  const plain = `${playerId}.${Math.ceil((now + HANDOFF_TTL_MS) / 1000)}`;
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64url");
};

const decrypt = (token: string, secret: string): string | null => {
  if (!/^[A-Za-z0-9_-]{40,200}$/.test(token)) return null;
  const raw = Buffer.from(token, "base64url");
  if (raw.length <= IV_BYTES + TAG_BYTES) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(secret), raw.subarray(0, IV_BYTES)).setAAD(AAD);
    decipher.setAuthTag(raw.subarray(raw.length - TAG_BYTES));
    const body = raw.subarray(IV_BYTES, raw.length - TAG_BYTES);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    return null; // wrong key or tampered
  }
};

/** The player id in a valid, unexpired token, else null. */
export const verifyHandoffToken = (token: string | null, secret: string, now: number): string | null => {
  const plain = token ? decrypt(token, secret) : null;
  const m = plain && /^([0-9a-f-]{36})\.(\d{1,12})$/.exec(plain);
  if (!m) return null;
  const [, id, expires] = m;
  const expiresMs = Number(expires) * 1000;
  if (!PLAYER_ID.test(id) || expiresMs < now || expiresMs > now + HANDOFF_TTL_MS + SKEW_MS) return null;
  return id;
};

/**
 * Where a request to `host` should be sent, or null to serve it here.
 * Only hosts listed in HANDOFF_FROM_HOSTS move, so preview deployments and the
 * new domain itself are never redirected.
 */
export const handoffOrigin = (
  host: string | null,
  siteUrl: string | undefined,
  fromHosts: string | undefined,
): string | null => {
  if (!host || !siteUrl || !fromHosts) return null;
  let target: URL;
  try {
    target = new URL(siteUrl);
  } catch {
    return null;
  }
  const from = fromHosts.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  const here = host.toLowerCase();
  if (here === target.host || !from.includes(here)) return null;
  return target.origin;
};

/** A same-site path to continue to after /migrate; anything else becomes "/". */
export const safeNextPath = (raw: string | null): string => {
  if (!raw || raw.length > 2048 || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  try {
    const url = new URL(raw, "https://flock.invalid");
    if (url.origin !== "https://flock.invalid" || url.pathname === "/migrate") return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
};

/**
 * Whether /migrate should switch this browser to the incoming id: whichever
 * player has played more days wins, so tapping "Bring back my streak" after
 * one fresh game on the new domain still restores a long streak. Ties go to
 * the incoming (older) player.
 */
export const shouldAdopt = (
  current: string | null,
  incoming: string,
  currentDays: number,
  incomingDays: number,
): boolean => current !== incoming && (current === null || incomingDays >= currentDays);

/** Query flag /migrate adds so the page can say "your streak came with you". */
export const MOVED_PARAM = "moved";

/** `next` with ?moved=1 added (next is already a safe same-site path). */
export const withMovedFlag = (next: string): string => {
  const url = new URL(next, "https://flock.invalid");
  url.searchParams.set(MOVED_PARAM, "1");
  return `${url.pathname}${url.search}${url.hash}`;
};

export interface MoveNoticeConfig {
  siteUrl: string | undefined;
  fromHosts: string | undefined;
  /** Last day to show the notice, "YYYY-MM-DD" (shown through the end of that day, UTC). */
  until: string | undefined;
}

/**
 * The "new home" notice, or null when there's no move in progress or the
 * notice has run its course. The restore link is offered to everyone: a
 * player who already started fresh here still gets their longer streak back
 * (see shouldAdopt), and one with more history here simply keeps it.
 */
export const moveNotice = (
  now: Date,
  { siteUrl, fromHosts, until }: MoveNoticeConfig,
): Omit<MoveNotice, "streak"> | null => {
  const from = fromHosts?.split(",").map((h) => h.trim()).find(Boolean);
  if (!siteUrl || !from || !until || !/^\d{4}-\d{2}-\d{2}$/.test(until)) return null;
  const end = Date.parse(`${until}T23:59:59.999Z`);
  if (Number.isNaN(end) || now.getTime() > end) return null;
  let site: URL;
  try {
    site = new URL(siteUrl);
  } catch {
    return null;
  }
  return {
    newHost: site.host,
    restoreUrl: `${site.protocol}//${from}/?restore=1`,
  };
};
