import { describe, expect, it } from "vitest";
import { formatDate, sortFindings } from "./format";

describe("formatDate", () => {
  it("formats ISO dates as dd.mm.yyyy", () => {
    expect(formatDate("2026-11-25T10:00:00+05:00")).toBe("25.11.2026");
    expect(formatDate("2026-03-01")).toBe("01.03.2026");
    expect(formatDate(null)).toBe("—");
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
