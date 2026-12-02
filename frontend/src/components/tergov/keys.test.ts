import { describe, expect, it } from "vitest";
import { isTyping } from "./keys";

// no DOM in the test runner: element-shaped stubs are enough for a tag check
const el = (tagName: string, editable = false) =>
  ({ tagName, isContentEditable: editable, getAttribute: () => (editable ? "true" : null) }) as unknown as EventTarget;

describe("isTyping", () => {
  it("is true in fields the inspector types into", () => {
    expect(isTyping(el("INPUT"))).toBe(true);
    expect(isTyping(el("TEXTAREA"))).toBe(true);
    expect(isTyping(el("SELECT"))).toBe(true);
    expect(isTyping(el("DIV", true))).toBe(true);
  });
  it("is false elsewhere", () => {
    expect(isTyping(el("BUTTON"))).toBe(false);
    expect(isTyping(el("BODY"))).toBe(false);
    expect(isTyping(null)).toBe(false);
    expect(isTyping({} as EventTarget)).toBe(false);
  });
});
