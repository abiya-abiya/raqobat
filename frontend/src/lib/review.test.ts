import { describe, expect, it } from "vitest";
import { nextPending, ring } from "./review";

const f = (id: number, decision: "pending" | "confirmed" | "rejected") => ({ id, decision });

describe("nextPending", () => {
  it("returns the next pending finding after the current one", () => {
    const list = [f(1, "confirmed"), f(2, "pending"), f(3, "confirmed"), f(4, "pending")];
    expect(nextPending(list, 2)).toBe(4);
  });

  it("wraps around to the start", () => {
    const list = [f(1, "pending"), f(2, "confirmed"), f(3, "pending")];
    expect(nextPending(list, 3)).toBe(1);
  });

  it("returns null when nothing else is pending", () => {
    expect(nextPending([f(1, "pending"), f(2, "rejected")], 1)).toBeNull();
    expect(nextPending([], null)).toBeNull();
  });

  it("starts from the top when nothing is selected", () => {
    expect(nextPending([f(5, "confirmed"), f(6, "pending")], null)).toBe(6);
  });
});

describe("ring", () => {
  it("computes the stroke offset of a progress ring", () => {
    const r = ring(25, 100, 40);
    expect(r.circumference).toBeCloseTo(2 * Math.PI * 40);
    expect(r.offset).toBeCloseTo(r.circumference * 0.75);
  });

  it("clamps to the range and handles an empty total", () => {
    expect(ring(150, 100, 10).offset).toBe(0);
    expect(ring(3, 0, 10).offset).toBeCloseTo(2 * Math.PI * 10);
  });
});
