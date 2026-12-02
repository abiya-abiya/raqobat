import { describe, expect, it } from "vitest";
import { splitByQuote } from "./highlight";

describe("splitByQuote", () => {
  it("marks the quoted part of the clause", () => {
    expect(splitByQuote("Kompaniya shartni bir tomonlama oʻzgartiradi.", "bir tomonlama")).toEqual([
      { text: "Kompaniya shartni ", mark: false },
      { text: "bir tomonlama", mark: true },
      { text: " oʻzgartiradi.", mark: false },
    ]);
  });

  it("returns the whole text unmarked when the quote is missing or empty", () => {
    expect(splitByQuote("Matn.", "yoʻq")).toEqual([{ text: "Matn.", mark: false }]);
    expect(splitByQuote("Matn.", "")).toEqual([{ text: "Matn.", mark: false }]);
  });

  it("finds the quote despite different whitespace", () => {
    const parts = splitByQuote("Pul\nqaytarilmaydi va boshqalar", "Pul qaytarilmaydi");
    expect(parts[0]).toEqual({ text: "Pul\nqaytarilmaydi", mark: true });
  });

  it("marks a quote that covers the whole clause", () => {
    expect(splitByQuote("Hammasi.", "Hammasi.")).toEqual([{ text: "Hammasi.", mark: true }]);
  });
});
