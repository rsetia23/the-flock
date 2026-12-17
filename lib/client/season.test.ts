import { afterEach, describe, expect, it, vi } from "vitest";
import { isSeason, seasonOn } from "./season";
import { SEASON_COLORS, SEASON_ICONS, themeScript } from "./theme";

describe("seasonOn", () => {
  it("is winter from Dec 17 through Dec 30", () => {
    expect(seasonOn(12, 17)).toBe("winter");
    expect(seasonOn(12, 25)).toBe("winter");
    expect(seasonOn(12, 30)).toBe("winter");
  });

  it("is New Year's on Dec 31 and Jan 1", () => {
    expect(seasonOn(12, 31)).toBe("nye");
    expect(seasonOn(1, 1)).toBe("nye");
  });

  it("is the everyday look the rest of the year", () => {
    expect(seasonOn(12, 16)).toBeNull();
    expect(seasonOn(1, 2)).toBeNull();
    expect(seasonOn(7, 4)).toBeNull();
  });
});

describe("isSeason", () => {
  it("knows the season names", () => {
    expect(isSeason("winter")).toBe(true);
    expect(isSeason("nye")).toBe(true);
    expect(isSeason("summer")).toBe(false);
    expect(isSeason(null)).toBe(false);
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

  /** The season the script picks at this instant. */
  const at = (iso: string) => {
    vi.setSystemTime(new Date(iso));
    return runScript().season;
  };

  it("turns winter on by the date in the game time zone", () => {
    vi.useFakeTimers();
    // 03:00 UTC on Dec 17 is still Dec 16 in New York.
    vi.setSystemTime(new Date("2026-12-17T03:00:00Z"));
    expect(runScript()).toMatchObject({ season: undefined, icons: [] });
    vi.setSystemTime(new Date("2026-12-17T06:00:00Z"));
    expect(runScript()).toEqual({
      season: "winter",
      theme: "light",
      color: SEASON_COLORS.winter.light,
      icons: [SEASON_ICONS.winter],
    });
  });

  it("hands winter over to New Year's at midnight in New York, then turns off", () => {
    vi.useFakeTimers();
    // Late on Dec 30 in New York (already Dec 31 in UTC): still winter.
    expect(at("2026-12-31T04:00:00Z")).toBe("winter");
    vi.setSystemTime(new Date("2026-12-31T06:00:00Z"));
    expect(runScript()).toEqual({
      season: "nye",
      theme: "light",
      color: SEASON_COLORS.nye.light,
      icons: [SEASON_ICONS.nye],
    });
    // Late on Jan 1 in New York (already Jan 2 in UTC): still New Year's.
    expect(at("2027-01-02T04:00:00Z")).toBe("nye");
    expect(at("2027-01-02T06:00:00Z")).toBeUndefined();
    // Not on for the rest of the year.
    expect(at("2027-07-04T12:00:00Z")).toBeUndefined();
  });

  it("honors ?season= overrides", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-07-04T12:00:00Z"));
    expect(runScript("?season=winter").season).toBe("winter");
    expect(runScript("?season=nye").season).toBe("nye");
    expect(runScript("?season=summer").season).toBeUndefined();
    vi.setSystemTime(new Date("2026-12-25T12:00:00Z"));
    expect(runScript("?x=1&season=off").season).toBeUndefined();
    expect(runScript("?season=nye").season).toBe("nye");
  });
});
