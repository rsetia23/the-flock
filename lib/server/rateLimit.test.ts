import { describe, expect, it } from "vitest";
import { clientIp, rateLimit } from "./rateLimit";

describe("rateLimit", () => {
  it("allows up to max requests in a window, then blocks", () => {
    const results = Array.from({ length: 4 }, () => rateLimit("test:a", 3, 60_000, 1_000));
    expect(results).toEqual([true, true, true, false]);
  });

  it("resets once the window has passed", () => {
    for (let i = 0; i < 3; i++) rateLimit("test:b", 2, 60_000, 1_000);
    expect(rateLimit("test:b", 2, 60_000, 30_000)).toBe(false);
    expect(rateLimit("test:b", 2, 60_000, 61_000)).toBe(true);
  });

  it("counts each key separately", () => {
    rateLimit("test:c", 1, 60_000, 1_000);
    expect(rateLimit("test:c", 1, 60_000, 1_000)).toBe(false);
    expect(rateLimit("test:d", 1, 60_000, 1_000)).toBe(true);
  });
});

describe("clientIp", () => {
  it("takes the first x-forwarded-for address", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
