import { describe, expect, it } from "vitest";
import {
  ADMIN_SESSION_MS,
  adminReturnPath,
  adminSessionValue,
  checkAdminPassword,
  isAdminSession,
} from "./adminAuth";

const PASSWORD = "correct-horse-battery";
const NOW = 1_800_000_000_000;

describe("checkAdminPassword", () => {
  it("accepts only the exact password", () => {
    expect(checkAdminPassword(PASSWORD, PASSWORD)).toBe(true);
    expect(checkAdminPassword("correct-horse-batter", PASSWORD)).toBe(false);
    expect(checkAdminPassword("", PASSWORD)).toBe(false);
  });

  it("refuses everything when the password is missing or too short", () => {
    expect(checkAdminPassword("", undefined)).toBe(false);
    expect(checkAdminPassword("short", "short")).toBe(false);
  });
});

describe("admin sessions", () => {
  it("accepts a fresh session until it expires", () => {
    const value = adminSessionValue(NOW, PASSWORD)!;
    expect(isAdminSession(value, NOW, PASSWORD)).toBe(true);
    expect(isAdminSession(value, NOW + ADMIN_SESSION_MS - 1, PASSWORD)).toBe(true);
    expect(isAdminSession(value, NOW + ADMIN_SESSION_MS, PASSWORD)).toBe(false);
  });

  it("signs every device out when the password changes", () => {
    const value = adminSessionValue(NOW, PASSWORD)!;
    expect(isAdminSession(value, NOW, "a-different-password")).toBe(false);
  });

  it("rejects tampered, forged and malformed cookies", () => {
    const value = adminSessionValue(NOW, PASSWORD)!;
    const [expiry, sig] = value.split(".");
    // Pushing the expiry out breaks the signature.
    expect(isAdminSession(`${Number(expiry) + 1000}.${sig}`, NOW, PASSWORD)).toBe(false);
    expect(isAdminSession(`${expiry}.${sig.slice(1)}x`, NOW, PASSWORD)).toBe(false);
    for (const bad of [undefined, "", "abc", `${expiry}.`, `.${sig}`, `${expiry}.${sig}.x`]) {
      expect(isAdminSession(bad, NOW, PASSWORD)).toBe(false);
    }
  });

  it("rejects sessions that claim to last longer than 30 days", () => {
    // Even if correctly signed (e.g. minted with a clock far in the future).
    const value = adminSessionValue(NOW + ADMIN_SESSION_MS, PASSWORD)!;
    expect(isAdminSession(value, NOW, PASSWORD)).toBe(false);
  });

  it("has no sessions when no password is set", () => {
    expect(adminSessionValue(NOW, undefined)).toBeNull();
    const value = adminSessionValue(NOW, PASSWORD)!;
    expect(isAdminSession(value, NOW, undefined)).toBe(false);
  });
});

describe("adminReturnPath", () => {
  it("keeps admin paths", () => {
    expect(adminReturnPath("/admin")).toBe("/admin");
    expect(adminReturnPath("/admin?date=2026-12-14&answers=1")).toBe("/admin?date=2026-12-14&answers=1");
  });

  it("sends anything else to /admin", () => {
    for (const bad of [undefined, null, "", "/", "/administrator", "//evil.example/admin", "https://evil.example/admin", "/admin/sign-in", "/api/today"]) {
      expect(adminReturnPath(bad)).toBe("/admin");
    }
  });
});
