import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  gameDateOf,
  nextGameDayStart,
  puzzleNumber,
  startOfGameDate,
} from "./gameDay";
import { LAUNCH_DATE } from "./config";

describe("gameDateOf", () => {
  it("uses New York, not UTC (EST)", () => {
    expect(gameDateOf(new Date("2026-12-13T04:59:59Z"))).toBe("2026-12-12");
    expect(gameDateOf(new Date("2026-12-13T05:00:00Z"))).toBe("2026-12-13");
  });

  it("uses New York, not UTC (EDT)", () => {
    expect(gameDateOf(new Date("2027-07-01T03:59:59Z"))).toBe("2027-06-30");
    expect(gameDateOf(new Date("2027-07-01T04:00:00Z"))).toBe("2027-07-01");
  });
});

describe("startOfGameDate", () => {
  it("is 05:00Z in winter and 04:00Z in summer", () => {
    expect(startOfGameDate("2026-12-12").toISOString()).toBe("2026-12-12T05:00:00.000Z");
    expect(startOfGameDate("2027-07-01").toISOString()).toBe("2027-07-01T04:00:00.000Z");
  });

  it("handles the DST switch days", () => {
    // DST starts 2027-03-14 at 2am: that midnight is still EST.
    expect(startOfGameDate("2027-03-14").toISOString()).toBe("2027-03-14T05:00:00.000Z");
    expect(startOfGameDate("2027-03-15").toISOString()).toBe("2027-03-15T04:00:00.000Z");
    // DST ends 2027-11-07 at 2am: that midnight is still EDT.
    expect(startOfGameDate("2027-11-07").toISOString()).toBe("2027-11-07T04:00:00.000Z");
    expect(startOfGameDate("2027-11-08").toISOString()).toBe("2027-11-08T05:00:00.000Z");
  });

  it("round trips through gameDateOf", () => {
    for (const d of ["2026-12-12", "2027-03-14", "2027-03-15", "2027-11-07", "2028-02-29"]) {
      expect(gameDateOf(startOfGameDate(d))).toBe(d);
      expect(gameDateOf(new Date(startOfGameDate(d).getTime() - 1))).toBe(addDays(d, -1));
    }
  });
});

describe("nextGameDayStart", () => {
  it("is the next New York midnight", () => {
    expect(nextGameDayStart(new Date("2026-12-12T16:00:00Z")).toISOString()).toBe(
      "2026-12-13T05:00:00.000Z",
    );
    // 11pm in New York on the 12th is already the 13th in UTC.
    expect(nextGameDayStart(new Date("2026-12-13T04:00:00Z")).toISOString()).toBe(
      "2026-12-13T05:00:00.000Z",
    );
  });

  it("is 23 hours away on the spring-forward day", () => {
    const start = startOfGameDate("2027-03-14");
    expect(nextGameDayStart(start).getTime() - start.getTime()).toBe(23 * 3_600_000);
  });
});

describe("dates and puzzle numbers", () => {
  it("adds days across months and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("counts days between", () => {
    expect(daysBetween("2026-12-12", "2027-01-01")).toBe(20);
    expect(daysBetween("2027-03-14", "2027-03-15")).toBe(1);
  });

  it("starts at #1 on launch day", () => {
    expect(puzzleNumber(LAUNCH_DATE)).toBe(1);
    expect(puzzleNumber(addDays(LAUNCH_DATE, 141))).toBe(142);
  });

  it("rejects malformed dates", () => {
    expect(() => addDays("12/12/2026", 1)).toThrow();
  });
});
