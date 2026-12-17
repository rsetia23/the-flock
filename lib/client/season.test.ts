import { afterEach, describe, expect, it, vi } from "vitest";
import { isWinter } from "./season";
import { WINTER_COLORS, WINTER_ICON, themeScript } from "./theme";

describe("isWinter", () => {
  it("is on from Dec 17 through Dec 26", () => {
    expect(isWinter(12, 17)).toBe(true);
    expect(isWinter(12, 25)).toBe(true);
    expect(isWinter(12, 26)).toBe(true);
  });

  it("is off outside the window, including the rest of the year", () => {
    expect(isWinter(12, 16)).toBe(false);
    expect(isWinter(12, 27)).toBe(false);
    expect(isWinter(1, 1)).toBe(false);
    expect(isWinter(7, 4)).toBe(false);
  });
});

/** Run the head script against a minimal fake page and report what it set. */
const runScript = (search = "") => {
  const attrs: Record<string, string> = {};
  const meta = { id: "", name: "", content: "", setAttribute: (_: string, v: string) => (meta.content = v) };
  const icons: string[] = [];
  const doc = {
    documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) },
    getElementById: () => null,
    createElement: (tag: string) => (tag === "meta" ? meta : { rel: "", type: "", href: "" }),
    head: {
      querySelectorAll: () => [],
      appendChild: (el: { rel?: string; href?: string }) => {
        if (el.rel === "icon" && el.href) icons.push(el.href);
      },
    },
  };
  const win = { matchMedia: () => ({ matches: false, addEventListener: () => undefined }) };
  const storage = { getItem: () => null };
  new Function("document", "window", "localStorage", "location", themeScript)(doc, win, storage, { search });
  return { season: attrs["data-season"], theme: attrs["data-theme"], color: meta.content, icons };
};

describe("themeScript season", () => {
  afterEach(() => vi.useRealTimers());

  it("turns winter on and off by the date in the game time zone", () => {
    vi.useFakeTimers();
    // 03:00 UTC on Dec 17 is still Dec 16 in New York.
    vi.setSystemTime(new Date("2026-12-17T03:00:00Z"));
    expect(runScript()).toMatchObject({ season: undefined, icons: [] });
    vi.setSystemTime(new Date("2026-12-17T06:00:00Z"));
    expect(runScript()).toEqual({
      season: "winter",
      theme: "light",
      color: WINTER_COLORS.light,
      icons: [WINTER_ICON],
    });
    // Late on Dec 26 in New York (already Dec 27 in UTC): still on.
    vi.setSystemTime(new Date("2026-12-27T04:00:00Z"));
    expect(runScript().season).toBe("winter");
    vi.setSystemTime(new Date("2026-12-27T06:00:00Z"));
    expect(runScript().season).toBeUndefined();
    // Not on for the rest of the year.
    vi.setSystemTime(new Date("2027-07-04T12:00:00Z"));
    expect(runScript().season).toBeUndefined();
  });

  it("honors ?season= overrides", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-07-04T12:00:00Z"));
    expect(runScript("?season=winter").season).toBe("winter");
    vi.setSystemTime(new Date("2026-12-25T12:00:00Z"));
    expect(runScript("?x=1&season=off").season).toBeUndefined();
  });
});
