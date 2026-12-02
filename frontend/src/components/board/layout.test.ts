import { describe, expect, it } from "vitest";
import { columnLayout, radialLayout, tilt } from "./layout";

describe("radialLayout", () => {
  it("places items evenly on a circle around the centre", () => {
    const pos = radialLayout({ x: 100, y: 100 }, ["a", "b", "c", "d"], 50);
    expect(Object.keys(pos)).toEqual(["a", "b", "c", "d"]);
    for (const p of Object.values(pos)) {
      expect(Math.hypot(p.x - 100, p.y - 100)).toBeCloseTo(50);
    }
    expect(pos.a.y).toBeCloseTo(50); // first item at the top
  });

  it("can spread items over an arc only", () => {
    // 0° is up and angles run clockwise: -90° is left, 0° up, 90° right
    const pos = radialLayout({ x: 0, y: 0 }, ["a", "b", "c"], 10, { from: -90, to: 90 });
    expect(pos.a.x).toBeCloseTo(-10);
    expect(pos.b.y).toBeCloseTo(-10);
    expect(pos.c.x).toBeCloseTo(10);
  });
});

describe("columnLayout", () => {
  it("puts each column at its own x and centres it vertically", () => {
    const pos = columnLayout([["doc"], ["c1", "c2", "c3"]], { gapX: 300, gapY: 100 });
    expect(pos.doc).toEqual({ x: 0, y: 100 });
    expect(pos.c1).toEqual({ x: 300, y: 0 });
    expect(pos.c3).toEqual({ x: 300, y: 200 });
  });
});

describe("tilt", () => {
  it("is stable for an id and stays within ±1.5 degrees", () => {
    expect(tilt("clause-7")).toBe(tilt("clause-7"));
    for (const id of ["a", "b", "law:18", "doc-1", "x".repeat(30)]) {
      expect(Math.abs(tilt(id))).toBeLessThanOrEqual(1.5);
    }
    expect(new Set(["a", "b", "c", "d", "e"].map(tilt)).size).toBeGreaterThan(1);
  });
});
