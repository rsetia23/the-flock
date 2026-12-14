import { describe, expect, it, vi } from "vitest";
import {
  HANDOFF_TTL_MS,
  createHandoffToken,
  handoffOrigin,
  moveNotice,
  safeNextPath,
  shouldAdopt,
  verifyHandoffToken,
  withMovedFlag,
} from "./handoff";
import { playerCookieValue } from "./playerCookie";

const SECRET = "test-secret-that-is-at-least-32-characters";
const ID = "0b9f6a52-4c1e-4a8e-9d2b-3f1c2e5a7b90";
const NOW = 1_800_000_000_000;

describe("handoff tokens", () => {
  it("round-trips a player id", () => {
    const token = createHandoffToken(ID, SECRET, NOW);
    expect(verifyHandoffToken(token, SECRET, NOW + 1_000)).toBe(ID);
  });

  it("expires after the time limit", () => {
    const token = createHandoffToken(ID, SECRET, NOW);
    expect(verifyHandoffToken(token, SECRET, NOW + HANDOFF_TTL_MS - 1_000)).toBe(ID);
    expect(verifyHandoffToken(token, SECRET, NOW + HANDOFF_TTL_MS + 1_000)).toBeNull();
  });

  it("rejects a token signed with another secret", () => {
    const token = createHandoffToken(ID, "another-secret-that-is-at-least-32-chars", NOW);
    expect(verifyHandoffToken(token, SECRET, NOW)).toBeNull();
  });

  it("shows nothing readable: no player id or expiry in the URL", () => {
    const token = createHandoffToken(ID, SECRET, NOW);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token).not.toContain(ID);
    expect(token).not.toContain(ID.slice(0, 8));
    expect(token).not.toContain(String(Math.ceil((NOW + HANDOFF_TTL_MS) / 1000)));
    expect(Buffer.from(token, "base64url").toString("latin1")).not.toContain(ID.slice(0, 8));
  });

  it("is different every time, even for the same player", () => {
    expect(createHandoffToken(ID, SECRET, NOW)).not.toBe(createHandoffToken(ID, SECRET, NOW));
  });

  it("rejects any tampered byte", () => {
    const raw = Buffer.from(createHandoffToken(ID, SECRET, NOW), "base64url");
    for (const i of [0, 12, raw.length - 1]) {
      const bad = Buffer.from(raw);
      bad[i] ^= 1;
      expect(verifyHandoffToken(bad.toString("base64url"), SECRET, NOW)).toBeNull();
    }
    expect(verifyHandoffToken(raw.subarray(0, 20).toString("base64url"), SECRET, NOW)).toBeNull();
  });

  it("rejects an expiry too far ahead even when signed", () => {
    const token = createHandoffToken(ID, SECRET, NOW + 10 * 60_000);
    expect(verifyHandoffToken(token, SECRET, NOW)).toBeNull();
  });

  it("never accepts a player cookie as a token", () => {
    // Sign the cookie with the same secret, independent of the build environment.
    vi.stubEnv("PLAYER_COOKIE_SECRET", SECRET);
    try {
      expect(verifyHandoffToken(playerCookieValue(ID), SECRET, NOW)).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
    expect(verifyHandoffToken(null, SECRET, NOW)).toBeNull();
    expect(verifyHandoffToken("", SECRET, NOW)).toBeNull();
  });
});

describe("handoffOrigin", () => {
  const site = "https://playtheflock.com";
  const from = "the-flock.vercel.app, old.example.com";

  it("moves listed old hosts to the site origin", () => {
    expect(handoffOrigin("the-flock.vercel.app", site, from)).toBe("https://playtheflock.com");
    expect(handoffOrigin("OLD.example.com", site, from)).toBe("https://playtheflock.com");
  });

  it("leaves the new domain, previews and unconfigured setups alone", () => {
    expect(handoffOrigin("playtheflock.com", site, from)).toBeNull();
    expect(handoffOrigin("the-flock-git-branch.vercel.app", site, from)).toBeNull();
    expect(handoffOrigin("the-flock.vercel.app", site, undefined)).toBeNull();
    expect(handoffOrigin("the-flock.vercel.app", undefined, from)).toBeNull();
    expect(handoffOrigin(null, site, from)).toBeNull();
  });

  it("never redirects a host to itself", () => {
    expect(handoffOrigin("playtheflock.com", site, "playtheflock.com")).toBeNull();
  });
});

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/")).toBe("/");
    expect(safeNextPath("/results?day=2027-01-02")).toBe("/results?day=2027-01-02");
  });

  it("refuses anything that could leave the site", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "evil", null, ""]) {
      expect(safeNextPath(bad)).toBe("/");
    }
  });

  it("does not loop back into /migrate", () => {
    expect(safeNextPath("/migrate?t=x")).toBe("/");
  });
});

describe("shouldAdopt", () => {
  it("adopts into a browser with no player or a player who never played", () => {
    expect(shouldAdopt(null, ID, 0, 5)).toBe(true);
    expect(shouldAdopt("other", ID, 0, 5)).toBe(true);
  });

  it("restores a longer streak over a fresh start on the new domain", () => {
    expect(shouldAdopt("other", ID, 1, 40)).toBe(true);
  });

  it("keeps the new-domain player when they have played more days", () => {
    expect(shouldAdopt("other", ID, 12, 3)).toBe(false);
  });

  it("prefers the incoming (older) player on a tie", () => {
    expect(shouldAdopt("other", ID, 2, 2)).toBe(true);
  });

  it("does nothing when the id already matches", () => {
    expect(shouldAdopt(ID, ID, 0, 0)).toBe(false);
  });
});

describe("withMovedFlag", () => {
  it("adds moved=1 and keeps the rest of the path", () => {
    expect(withMovedFlag("/")).toBe("/?moved=1");
    expect(withMovedFlag("/?restore=1")).toBe("/?restore=1&moved=1");
    expect(withMovedFlag("/x?a=b#top")).toBe("/x?a=b&moved=1#top");
  });
});

describe("moveNotice", () => {
  const config = {
    siteUrl: "https://playtheflock.com",
    fromHosts: "the-flock.vercel.app",
    until: "2027-01-05",
  };

  it("points the restore link at the old domain", () => {
    expect(moveNotice(new Date("2026-12-20T12:00:00Z"), config)).toEqual({
      newHost: "playtheflock.com",
      restoreUrl: "https://the-flock.vercel.app/?restore=1",
    });
  });

  it("runs through the end of the last day, then stops", () => {
    expect(moveNotice(new Date("2027-01-05T23:59:00Z"), config)).not.toBeNull();
    expect(moveNotice(new Date("2027-01-06T00:00:01Z"), config)).toBeNull();
  });

  it("is off unless the move is fully configured", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(moveNotice(now, { ...config, until: undefined })).toBeNull();
    expect(moveNotice(now, { ...config, until: "next week" })).toBeNull();
    expect(moveNotice(now, { ...config, fromHosts: undefined })).toBeNull();
    expect(moveNotice(now, { ...config, siteUrl: undefined })).toBeNull();
  });
});
