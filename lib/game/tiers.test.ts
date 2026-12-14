import { describe, expect, it } from "vitest";
import { overallTierOf, tierOf } from "./tiers";

describe("tierOf", () => {
  it.each([
    [100, "herd"],
    [99, "bellwether"],
    [85, "bellwether"],
    [84, "flock"],
    [60, "flock"],
    [59, "straggler"],
    [30, "straggler"],
    [29, "lost"],
    [0, "lost"],
  ])("%i → %s", (score, id) => {
    expect(tierOf(score).id).toBe(id);
  });
});

describe("overallTierOf", () => {
  it("uses the average score", () => {
    expect(overallTierOf([100, 100, 60, 60, 80]).id).toBe("flock"); // avg 80
    expect(overallTierOf([90, 90, 90, 80, 80]).id).toBe("bellwether"); // avg 86
  });

  it("only gives herd when everything is 100", () => {
    expect(overallTierOf([100, 100, 100, 100, 100]).id).toBe("herd");
    expect(overallTierOf([100, 100, 100, 100, 99]).id).toBe("bellwether");
  });

  it("is lost with no scores", () => {
    expect(overallTierOf([]).id).toBe("lost");
  });
});
