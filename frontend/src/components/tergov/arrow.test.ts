import { describe, expect, it } from "vitest";
import { arrowHead, headPoints } from "./arrow";

describe("arrowHead", () => {
  it("points along the string and keeps the tip on its end", () => {
    const [tip, l, r] = arrowHead({ x: 100, y: 50 }, { x: 0, y: 50 }, 12)!;
    expect(tip).toEqual({ x: 100, y: 50 });
    expect(l.x).toBeCloseTo(88);
    expect(r.x).toBeCloseTo(88);
    expect(l.y + r.y).toBeCloseTo(100); // symmetric about the string
    expect(Math.abs(l.y - r.y)).toBeCloseTo(9);
  });

  it("turns with a diagonal string", () => {
    const [tip, l, r] = arrowHead({ x: 10, y: 10 }, { x: 0, y: 0 }, 10)!;
    const mid = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
    expect(Math.hypot(tip.x - mid.x, tip.y - mid.y)).toBeCloseTo(10);
    expect(mid.x).toBeCloseTo(10 - 10 / Math.SQRT2);
    expect(mid.y).toBeCloseTo(10 - 10 / Math.SQRT2);
  });

  it("has no direction for coinciding points", () => {
    expect(arrowHead({ x: 1, y: 1 }, { x: 1, y: 1 })).toBeNull();
  });

  it("formats points for an SVG polygon", () => {
    expect(headPoints([{ x: 1, y: 2 }, { x: 3.04, y: 4 }, { x: 5, y: 6 }])).toBe("1.0,2.0 3.0,4.0 5.0,6.0");
  });
});
