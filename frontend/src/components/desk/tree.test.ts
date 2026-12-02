import { describe, expect, it } from "vitest";
import { lineage, mergePositions, radialFrom, radialTree, ringRadii, sectors, tidyTree } from "./tree";
import type { TreeNode } from "./tree";

const tree: TreeNode = {
  id: "doc",
  children: [
    { id: "lawA", children: [{ id: "c1" }, { id: "c2" }, { id: "c3" }] },
    { id: "lawB", children: [{ id: "c4" }] },
    { id: "lawC" },
  ],
};

describe("radialTree", () => {
  it("puts the root at the origin and depth-1 nodes on the first ring", () => {
    const pos = radialTree(tree, [300, 600]);
    expect(pos.doc).toMatchObject({ x: 0, y: 0, depth: 0 });
    for (const id of ["lawA", "lawB", "lawC"]) expect(Math.hypot(pos[id].x, pos[id].y)).toBeCloseTo(300);
    for (const id of ["c1", "c2", "c3", "c4"]) expect(Math.hypot(pos[id].x, pos[id].y)).toBeCloseTo(600);
  });

  it("gives a leaf-heavy branch a wider sector", () => {
    const pos = radialTree(tree, [300, 600]);
    const spread = (ids: string[]) => Math.max(...ids.map((i) => pos[i].angle)) - Math.min(...ids.map((i) => pos[i].angle));
    expect(spread(["c1", "c2", "c3"])).toBeGreaterThan(0);
    // children sit inside their parent's sector, around its angle
    const mean = (["c1", "c2", "c3"].map((i) => pos[i].angle).reduce((a, b) => a + b, 0)) / 3;
    expect(mean).toBeCloseTo(pos.lawA.angle, 5);
  });
});

describe("radialFrom", () => {
  const edges = [
    { id: "e1", source: "doc", target: "lawA" },
    { id: "e2", source: "lawA", target: "c1" },
    { id: "e3", source: "doc", target: "lawB" },
    { id: "e4", source: "note", target: "note2" },
  ];
  it("builds a spanning tree of the reachable component from any root", () => {
    const t = radialFrom("lawA", edges);
    const ids: string[] = [];
    const walk = (n: TreeNode) => {
      ids.push(n.id);
      n.children?.forEach(walk);
    };
    walk(t);
    expect(ids.sort()).toEqual(["c1", "doc", "lawA", "lawB"]);
    expect(t.id).toBe("lawA");
  });

  it("returns only the root for a disconnected node", () => {
    expect(radialFrom("lonely", edges)).toEqual({ id: "lonely", children: [] });
  });
});

describe("lineage", () => {
  it("returns the edges on the path from a node back to the root", () => {
    const edges = [
      { id: "e1", source: "doc", target: "lawA" },
      { id: "e2", source: "lawA", target: "c1" },
      { id: "e3", source: "doc", target: "lawB" },
    ];
    expect([...lineage("doc", edges, "c1")].sort()).toEqual(["e1", "e2"]);
    expect(lineage("doc", edges, "doc").size).toBe(0);
  });
});

describe("mergePositions", () => {
  it("applies stored positions to known nodes and ignores unknown ids", () => {
    const base = [
      { id: "a", position: { x: 0, y: 0 } },
      { id: "b", position: { x: 5, y: 5 } },
    ];
    const out = mergePositions(base, { a: { x: 10, y: 20 }, gone: { x: 1, y: 1 } });
    expect(out.map((n) => n.position)).toEqual([{ x: 10, y: 20 }, { x: 5, y: 5 }]);
  });
});

describe("radialFrom with weak edges", () => {
  it("places a node under its strong parent even if a weak edge is met first", () => {
    const edges = [
      { id: "s1", source: "doc", target: "lawA" },
      { id: "s2", source: "doc", target: "lawB" },
      { id: "w1", source: "lawA", target: "c1" }, // weak: c1 only cites lawA as a second law
      { id: "s3", source: "lawB", target: "c1" }, // strong: c1's main law is lawB
    ];
    const t = radialFrom("doc", edges, (id) => id.startsWith("w"));
    const lawA = t.children!.find((c) => c.id === "lawA")!;
    const lawB = t.children!.find((c) => c.id === "lawB")!;
    expect(lawA.children).toEqual([]);
    expect(lawB.children!.map((c) => c.id)).toEqual(["c1"]);
  });
});

describe("radial fan and ring sizes", () => {
  it("fans a lone child's branch around it instead of wrapping the root", () => {
    const lone: TreeNode = { id: "root", children: [{ id: "a", children: [{ id: "b" }, { id: "c" }, { id: "d" }] }] };
    const pos = radialTree(lone, [100, 200]);
    for (const id of ["b", "c", "d"]) expect(Math.abs(pos[id].angle - pos.a.angle)).toBeLessThanOrEqual(110);
  });

  it("grows a crowded ring so neighbouring cards keep their distance", () => {
    const crowded: TreeNode = { id: "root", children: Array.from({ length: 40 }, (_, i) => ({ id: `n${i}` })) };
    const [r] = ringRadii(sectors(crowded), [300]);
    expect((r * 2 * Math.PI) / 40).toBeGreaterThanOrEqual(230);
  });

  it("keeps a clear gap between rings and the base radius when there is room", () => {
    const chain: TreeNode = { id: "root", children: [{ id: "a", children: [{ id: "b" }] }, { id: "x" }] };
    expect(ringRadii(sectors(chain), [300, 320])).toEqual([300, 600]);
  });
});

describe("ring sizes for real cards", () => {
  it("sizes a ring so that card rectangles on it do not overlap", () => {
    const t: TreeNode = { id: "root", children: Array.from({ length: 12 }, (_, i) => ({ id: `n${i}` })) };
    const pos = radialTree(t, ringRadii(sectors(t), [100], () => ({ w: 260, h: 118 })));
    const ids = t.children!.map((c) => c.id);
    for (let i = 0; i < ids.length; i++) {
      const a = pos[ids[i]];
      const b = pos[ids[(i + 1) % ids.length]];
      expect(Math.abs(a.x - b.x) >= 260 || Math.abs(a.y - b.y) >= 118).toBe(true);
    }
  });
});

describe("tidyTree", () => {
  const size = () => ({ w: 100, h: 50 });

  it("puts the root on top and its children one row below, side by side", () => {
    const t: TreeNode = { id: "r", children: [{ id: "a" }, { id: "b" }, { id: "c" }] };
    const pos = tidyTree(t, { size });
    expect(pos.r).toEqual({ x: 0, y: 0 });
    expect(["a", "b", "c"].map((i) => pos[i].y)).toEqual([140, 140, 140]);
    expect(["a", "b", "c"].map((i) => pos[i].x)).toEqual([-140, 0, 140]);
  });

  it("centres a parent over its children", () => {
    const t: TreeNode = { id: "r", children: [{ id: "a", children: [{ id: "a1" }, { id: "a2" }] }, { id: "b" }] };
    const pos = tidyTree(t, { size });
    expect(pos.a.x).toBeCloseTo((pos.a1.x + pos.a2.x) / 2);
  });

  it("never lets two cards overlap", () => {
    const t: TreeNode = {
      id: "r",
      children: [
        { id: "a", children: [{ id: "a1" }, { id: "a2", children: [{ id: "x1" }, { id: "x2" }, { id: "x3" }] }] },
        { id: "b", children: [{ id: "b1" }] },
        { id: "c" },
      ],
    };
    const pos = tidyTree(t, { size });
    const ids = Object.keys(pos);
    for (const i of ids)
      for (const j of ids) {
        if (i >= j) continue;
        const apart = Math.abs(pos[i].x - pos[j].x) >= 100 || Math.abs(pos[i].y - pos[j].y) >= 50;
        expect(apart, `${i} vs ${j}`).toBe(true);
      }
  });

  it("keeps a whole generation on one line, however many cards it has", () => {
    const t: TreeNode = { id: "r", children: Array.from({ length: 14 }, (_, i) => ({ id: `n${i}` })) };
    const pos = tidyTree(t, { size });
    expect(new Set(Array.from({ length: 14 }, (_, i) => pos[`n${i}`].y)).size).toBe(1);
  });

  it("lines a generation up even when its cards differ in size", () => {
    const sized = (id: string) => (id === "a" ? { w: 200, h: 150 } : { w: 100, h: 50 });
    const t: TreeNode = { id: "r", children: [{ id: "a", children: [{ id: "a1" }] }, { id: "b", children: [{ id: "b1" }] }] };
    const pos = tidyTree(t, { size: sized });
    expect(pos.a.y).toBe(pos.b.y);
    expect(pos.a1.y).toBe(pos.b1.y);
  });
});

describe("tidyTree, left to right", () => {
  const size = () => ({ w: 100, h: 50 });

  it("puts the root on the left and its children in the next column", () => {
    const t: TreeNode = { id: "r", children: [{ id: "a" }, { id: "b" }, { id: "c" }] };
    const pos = tidyTree(t, { size, direction: "right" });
    expect(pos.r).toEqual({ x: 0, y: 0 });
    expect(["a", "b", "c"].map((i) => pos[i].x)).toEqual([220, 220, 220]);
    expect(["a", "b", "c"].map((i) => pos[i].y)).toEqual([-78, 0, 78]);
  });

  it("gives every generation its own column, with mixed card widths", () => {
    const sized = (id: string) => (id === "a" ? { w: 300, h: 50 } : { w: 100, h: 50 });
    const t: TreeNode = { id: "r", children: [{ id: "a", children: [{ id: "a1" }] }, { id: "b", children: [{ id: "b1" }, { id: "b2" }] }] };
    const pos = tidyTree(t, { size: sized, direction: "right" });
    expect(pos.a.x).toBe(pos.b.x);
    expect(new Set([pos.a1.x, pos.b1.x, pos.b2.x]).size).toBe(1);
    expect(pos.a1.x - pos.a.x).toBeGreaterThanOrEqual(150 + 50);
  });

  it("never lets two cards overlap", () => {
    const t: TreeNode = {
      id: "r",
      children: [
        { id: "a", children: [{ id: "a1" }, { id: "a2", children: [{ id: "x1" }, { id: "x2" }, { id: "x3" }] }] },
        { id: "b", children: [{ id: "b1" }] },
        { id: "c" },
      ],
    };
    const pos = tidyTree(t, { size, direction: "right" });
    const ids = Object.keys(pos);
    for (const i of ids)
      for (const j of ids) {
        if (i >= j) continue;
        const apart = Math.abs(pos[i].x - pos[j].x) >= 100 || Math.abs(pos[i].y - pos[j].y) >= 50;
        expect(apart, `${i} vs ${j}`).toBe(true);
      }
  });
});

describe("radialFrom remembers strings", () => {
  it("records the string each card was reached by", () => {
    const t = radialFrom("doc", [
      { id: "e1", source: "doc", target: "law" },
      { id: "e2", source: "clause", target: "law" },
    ]);
    expect(t.children![0]).toMatchObject({ id: "law", via: "e1" });
    expect(t.children![0].children![0]).toMatchObject({ id: "clause", via: "e2" });
  });
});
