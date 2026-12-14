import { describe, expect, it } from "vitest";
import { nextChoice, resolveTheme, themeScript } from "./theme";

describe("resolveTheme", () => {
  it("follows the OS with no stored choice", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(null, false)).toBe("light");
  });

  it("prefers a stored choice over the OS", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("ignores junk in storage", () => {
    expect(resolveTheme("purple", true)).toBe("dark");
  });
});

describe("nextChoice", () => {
  it("stores an override when flipping away from the OS theme", () => {
    expect(nextChoice("dark", true)).toBe("light");
    expect(nextChoice("light", false)).toBe("dark");
  });

  it("clears the override when flipping back to the OS theme", () => {
    expect(nextChoice("light", true)).toBeNull();
    expect(nextChoice("dark", false)).toBeNull();
  });
});

describe("themeScript", () => {
  it("is valid JavaScript", () => {
    expect(() => new Function(themeScript)).not.toThrow();
  });
});
