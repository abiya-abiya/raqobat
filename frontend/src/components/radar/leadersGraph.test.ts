import { describe, expect, it } from "vitest";
import type { LeaderEdge } from "../../lib/types";
import { arrow, dayX, depths, layout, strokeFor } from "./leadersGraph";

const edge = (leader: string, follower: string, strength = 0.5): LeaderEdge => ({
  leader, follower, leader_id: null, follower_id: null, count: 6, opportunities: 7, share: 0.85, median_lag: 1,
  expected: 1, lift: 5, p: 0.01, reverse: 0, strength, pairs: [], text: "",
});

describe("depths", () => {
  it("puts leaders first and a follower of a follower one column further", () => {
    const d = depths([edge("A", "B"), edge("B", "C"), edge("A", "D")]);
    expect([d.get("A"), d.get("B"), d.get("C"), d.get("D")]).toEqual([0, 1, 2, 1]);
  });

  it("stops on a cycle", () => {
    const d = depths([edge("A", "B"), edge("B", "A")]);
    expect(Math.max(...d.values())).toBeLessThanOrEqual(3);
  });
});

describe("layout", () => {
  it("places leaders left of followers and keeps every node inside the box", () => {
    const nodes = layout([edge("A", "B"), edge("A", "C")], 400, 200);
    const by = Object.fromEntries(nodes.map((n) => [n.name, n]));
    expect(by.A.x).toBeLessThan(by.B.x);
    expect(by.B.x).toBe(by.C.x);
    expect(by.B.y).not.toBe(by.C.y);
    for (const n of nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(400);
      expect(n.y).toBeGreaterThan(0);
      expect(n.y).toBeLessThan(200);
    }
  });

  it("orders a column by strength of leadership", () => {
    const nodes = layout([edge("A", "X", 0.2), edge("B", "Y", 0.9)], 300, 200);
    const col0 = nodes.filter((n) => n.depth === 0).map((n) => n.name);
    expect(col0).toEqual(["B", "A"]);
  });
});

describe("arrow", () => {
  it("is trimmed to the node borders with the head on the follower", () => {
    const a = arrow({ x: 0, y: 0 }, { x: 100, y: 0 }, 10, 20)!;
    expect(a.from).toEqual({ x: 10, y: 0 });
    expect(a.to).toEqual({ x: 80, y: 0 });
    expect(a.head![0]).toEqual({ x: 80, y: 0 });
    expect(a.lineEnd.x).toBeLessThan(80);
  });

  it("draws nothing when the circles touch", () => {
    expect(arrow({ x: 0, y: 0 }, { x: 25, y: 0 }, 10, 15)).toBeNull();
  });
});

describe("scales", () => {
  it("makes stronger edges thicker, within bounds", () => {
    expect(strokeFor(1)).toBeGreaterThan(strokeFor(0.2));
    expect(strokeFor(5)).toBe(strokeFor(1));
    expect(strokeFor(-1)).toBe(strokeFor(0));
  });

  it("maps days onto the timeline and flags unknown days", () => {
    const days = ["2026-01-01", "2026-01-02", "2026-01-03"];
    expect(dayX(days, "2026-01-01", 10, 110)).toBe(10);
    expect(dayX(days, "2026-01-02", 10, 110)).toBe(60);
    expect(dayX(days, "2026-01-03", 10, 110)).toBe(110);
    expect(dayX(days, "2026-02-01", 10, 110)).toBe(-1);
  });
});
