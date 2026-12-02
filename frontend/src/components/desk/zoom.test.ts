import { describe, expect, it } from "vitest";
import { wheelFactor, zoomAround } from "./zoom";

describe("wheelFactor", () => {
  it("zooms about a fifth per mouse notch, both ways", () => {
    expect(wheelFactor({ deltaY: -100, deltaMode: 0, ctrlKey: false })).toBeCloseTo(1.21, 2);
    expect(wheelFactor({ deltaY: 100, deltaMode: 0, ctrlKey: false })).toBeCloseTo(0.827, 2);
  });

  it("keeps a trackpad pinch fine-grained", () => {
    const f = wheelFactor({ deltaY: -3, deltaMode: 0, ctrlKey: true });
    expect(f).toBeGreaterThan(1.02);
    expect(f).toBeLessThan(1.06);
  });

  it("treats Ctrl with a mouse notch as a notch, not a fourfold jump", () => {
    expect(wheelFactor({ deltaY: -100, deltaMode: 0, ctrlKey: true })).toBeCloseTo(1.21, 2);
  });

  it("reads line-based wheels too", () => {
    expect(wheelFactor({ deltaY: -3, deltaMode: 1, ctrlKey: false })).toBeCloseTo(Math.exp(48 * 0.0019), 3);
  });
});

describe("zoomAround", () => {
  it("keeps the point under the pointer where it was", () => {
    const v = { x: 120, y: -40, zoom: 0.5 };
    const after = zoomAround(v, 0.8, 300, 200);
    const before = { x: (300 - v.x) / v.zoom, y: (200 - v.y) / v.zoom };
    expect((300 - after.x) / after.zoom).toBeCloseTo(before.x);
    expect((200 - after.y) / after.zoom).toBeCloseTo(before.y);
    expect(after.zoom).toBe(0.8);
  });
});
