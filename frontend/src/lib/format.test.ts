import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatTime, searchKey, sortFindings } from "./format";

describe("formatDate", () => {
  it("formats ISO dates as dd.mm.yyyy", () => {
    expect(formatDate("2026-11-25T10:00:00+05:00")).toBe("25.11.2026");
    expect(formatDate("2026-03-01")).toBe("01.03.2026");
    expect(formatDate(null)).toBe("—");
  });
});

describe("clock times", () => {
  it("are Tashkent times whatever zone the laptop is set to", () => {
    // 07:26 UTC is 12:26 in Tashkent (UTC+5, no daylight saving)
    expect(formatTime("2026-12-03T07:26:10Z")).toBe("12:26");
    expect(formatDateTime("2026-12-03T21:05:00Z")).toBe("04.12.2026, 02:05");
    expect(formatTime("not a date")).toBe("—");
  });
});

describe("sortFindings", () => {
  it("orders by severity, then by position in the document", () => {
    const f = (id: number, severity: "low" | "medium" | "high" | null, position: number) => ({
      id,
      severity,
      clause: { position },
    });
    const sorted = sortFindings([f(1, "low", 0), f(2, "high", 5), f(3, "high", 1), f(4, "medium", 2)]);
    expect(sorted.map((x) => x.id)).toEqual([3, 2, 4, 1]);
  });
});

describe("searchKey", () => {
  it("matches the new alphabet, the old one and plain letters", () => {
    for (const q of ["şakar", "shakar", "sakar", "ŞAKAR"]) expect(searchKey("Şakar").includes(searchKey(q))).toBe(true);
    for (const q of ["özbek", "o'zbek", "oʻzbek", "ozbek"]) expect(searchKey("O'ZBEKNEFTGAZ AJ").includes(searchKey(q))).toBe(true);
    expect(searchKey("Buğdoy uni").includes(searchKey("bug'doy"))).toBe(true);
  });
});
