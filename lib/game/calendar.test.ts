import { describe, expect, it } from "vitest";
import { addMonths, formatMonth, monthGrid, monthOf } from "./calendar";

describe("monthGrid", () => {
  it("puts the 1st under its weekday, Sunday first", () => {
    const weeks = monthGrid("2026-12"); // Dec 1, 2026 is a Tuesday
    expect(weeks[0]).toEqual([null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(weeks.at(-1)).toEqual(["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null]);
    expect(weeks).toHaveLength(5);
  });

  it("holds every day of the month once, in full weeks", () => {
    for (const month of ["2027-02", "2028-02", "2027-08", "2026-11"]) {
      const weeks = monthGrid(month);
      const days = weeks.flat().filter((d) => d !== null);
      const expected = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
      expect(days).toHaveLength(expected);
      expect(new Set(days).size).toBe(expected);
      expect(weeks.every((w) => w.length === 7)).toBe(true);
    }
  });

  it("fits a February that starts on Sunday in 4 weeks", () => {
    expect(monthGrid("2026-02")).toHaveLength(4);
  });
});

describe("months", () => {
  it("steps across years", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(addMonths("2026-03", -14)).toBe("2025-01");
  });

  it("names and finds them", () => {
    expect(monthOf("2026-12-14")).toBe("2026-12");
    expect(formatMonth("2026-12")).toBe("December 2026");
  });
});
