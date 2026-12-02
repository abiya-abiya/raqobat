import { describe, expect, it } from "vitest";
import { scissorsOffset, stringGeometry } from "./geometry";

const box = (x: number, y: number, w = 100, h = 50) => ({ x, y, w, h });

describe("stringGeometry", () => {
  it("puts the label on the middle of a string", () => {
    const g = stringGeometry(box(0, 0), box(400, 0), "curve");
    expect(g.label.x).toBeCloseTo(200);
  });

  it("finds the nearest point of a curved string and the normal there", () => {
    const g = stringGeometry(box(0, 0), box(400, 0), "curve");
    const n = g.nearest({ x: 200, y: -80 });
    expect(n.x).toBeCloseTo(200, 0);
    expect(Math.hypot(n.nx, n.ny)).toBeCloseTo(1);
    // a horizontal string has a vertical normal
    expect(Math.abs(n.nx)).toBeLessThan(0.05);
  });

  it("knows which piece of a tree branch was clicked", () => {
    const g = stringGeometry(box(0, 0), box(300, 400), "elbow");
    const bus = g.nearest({ x: 150, y: 70 });
    expect(Math.abs(bus.ny)).toBeCloseTo(1);
    const drop = g.nearest({ x: 305, y: 300 });
    expect(Math.abs(drop.nx)).toBeCloseTo(1);
    expect(drop.x).toBeCloseTo(300);
  });
});

describe("stringGeometry, left-to-right branches", () => {
  it("runs out of the parent's right side and into the child's left side", () => {
    const g = stringGeometry(box(0, 0), box(400, 300), "elbow-right");
    expect(g.path.startsWith("M50 0")).toBe(true);
    expect(g.path.endsWith("H 350")).toBe(true);
    expect(g.label.y).toBeCloseTo(300);
  });

  it("knows which piece of a left-to-right branch was clicked", () => {
    const g = stringGeometry(box(0, 0), box(400, 300), "elbow-right");
    const bus = g.nearest({ x: 96, y: 150 });
    expect(Math.abs(bus.nx)).toBeCloseTo(1);
    const into = g.nearest({ x: 300, y: 304 });
    expect(Math.abs(into.ny)).toBeCloseTo(1);
    expect(into.y).toBeCloseTo(300);
  });
});

describe("scissorsOffset", () => {
  it("points toward the middle of the canvas", () => {
    const o = scissorsOffset({ nx: 0, ny: 1 }, { x: 0, y: 0 }, { x: 0, y: -500 }, { w: 90, h: 36 });
    expect(o.dy).toBeLessThan(0);
  });

  it("keeps the button clear of the string and of its label", () => {
    // a vertical string: the button moves sideways by half its width, half the label's width and a gap
    const o = scissorsOffset({ nx: 1, ny: 0 }, { x: 0, y: 0 }, { x: 500, y: 0 }, { w: 90, h: 36 }, { w: 80, h: 20 }, 16);
    expect(o.dx).toBe(45 + 40 + 16);
    expect(o.dy).toBe(0);
  });
});

describe("placeLabel", () => {
  it("keeps the middle when nothing is in the way", async () => {
    const { placeLabel } = await import("./geometry");
    const g = stringGeometry(box(0, 0), box(800, 0), "curve");
    expect(placeLabel(g, [], { w: 80, h: 24 }).x).toBeCloseTo(g.label.x, 0);
  });

  it("slides the label off a card that sits on the middle of the string", async () => {
    const { placeLabel } = await import("./geometry");
    const g = stringGeometry(box(0, 0), box(800, 0), "curve");
    const card = box(g.label.x, g.label.y, 220, 120);
    const p = placeLabel(g, [card], { w: 80, h: 24 });
    const overlaps = Math.abs(p.x - card.x) < (card.w + 80) / 2 && Math.abs(p.y - card.y) < (card.h + 24) / 2;
    expect(overlaps).toBe(false);
  });
});

describe("stringGeometry with trimmed ends", () => {
  it("starts and ends a curve at the card borders, not under the cards", () => {
    const g = stringGeometry(box(0, 0, 200, 100), box(600, 0, 200, 100), "curve", { trim: true });
    const [x1, y1] = g.path.match(/^M(-?[\d.]+) (-?[\d.]+)/)!.slice(1).map(Number);
    expect(x1).toBeGreaterThanOrEqual(100 - 0.5);
    expect(Math.abs(y1)).toBeLessThanOrEqual(50 + 0.5);
    const end = g.path.trim().split(" ").slice(-2).map(Number);
    expect(end[0]).toBeLessThanOrEqual(500 + 0.5);
  });

  it("keeps centres when the cards overlap", () => {
    const g = stringGeometry(box(0, 0, 200, 100), box(50, 0, 200, 100), "curve", { trim: true });
    expect(g.path.startsWith("M0 0")).toBe(true);
  });
});
