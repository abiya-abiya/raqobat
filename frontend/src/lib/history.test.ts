import { describe, expect, it } from "vitest";
import { boundaryIndex, historyNote, partOf } from "./history";

const days = ["2026-11-19", "2026-11-20", "2026-11-23", "2026-11-24"];
const h = { synthetic_until: "2026-11-20", real_from: "2026-11-23" };

describe("history boundary", () => {
  it("finds the first real day", () => {
    expect(boundaryIndex(days, "2026-11-23")).toBe(2);
    expect(boundaryIndex(days, "2026-11-21")).toBe(2); // a weekend start falls on the next trading day
  });
  it("has no boundary at an end or without a market history", () => {
    expect(boundaryIndex(days, "2026-11-01")).toBeNull();
    expect(boundaryIndex(days, "2027-01-01")).toBeNull();
    expect(boundaryIndex(days, null)).toBeNull();
  });
  it("words the note in the new alphabet", () => {
    expect(historyNote(h)).toBe("20.11.2026 gaça tarix sintetik (Namuna sotuvçilar), 23.11.2026 dan boşlab haqiqiy UZEX maʼlumoti.");
  });
  it("tells which part a day is in", () => {
    expect(partOf("2026-11-20", h)).toBe("synthetic");
    expect(partOf("2026-11-23", h)).toBe("real");
    expect(partOf("2026-11-23", null)).toBeNull();
  });
});
