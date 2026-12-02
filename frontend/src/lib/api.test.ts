import { describe, expect, it } from "vitest";
import { urls } from "./api";

describe("urls", () => {
  it("builds endpoint paths", () => {
    expect(urls.documents()).toBe("/api/documents");
    expect(urls.versions(3)).toBe("/api/documents/3/versions");
    expect(urls.diff(3, 4, 9)).toBe("/api/documents/3/diff?from_id=4&to_id=9");
    expect(urls.analyze(7)).toBe("/api/versions/7/analyze");
    expect(urls.findings(7)).toBe("/api/versions/7/findings");
    expect(urls.review(11)).toBe("/api/findings/11/review");
    expect(urls.directive(7)).toBe("/api/versions/7/directive.docx");
    expect(urls.law("consumer:12-1")).toBe("/api/laws/consumer%3A12-1");
  });
});
