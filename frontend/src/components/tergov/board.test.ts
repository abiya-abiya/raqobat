import { describe, expect, it } from "vitest";
import type { Board, EntityRef } from "../../lib/types";
import { addEntities, addNote, addString, arc, moveNode, nodeId, removeNode, removeNote, togglePin, updateNote } from "./board";

const empty = (): Board => ({ nodes: [], strings: [], notes: [] });
const start = (): Board => ({
  nodes: [{ id: "market:lpg", kind: "market", ref: "lpg", x: 0, y: 0, pinned: false }],
  strings: [],
  notes: [],
});
const seller = (n: number): EntityRef => ({ kind: "seller", ref: String(n), title: `Namuna ${n}`, subtitle: "" });
const edge = (n: number) => ({ a: "market:lpg", b: `seller:${n}`, label: "uluş 10,0%" });

describe("nodeId", () => {
  it("joins kind and ref", () => expect(nodeId("law", "competition:13")).toBe("law:competition:13"));
});

describe("arc", () => {
  it("puts one point straight to the right", () => {
    expect(arc({ x: 10, y: 20 }, 1, 300)).toEqual([{ x: 310, y: 20 }]);
  });
  it("spreads points apart, never wider than 150 degrees on the first ring", () => {
    const pts = arc({ x: 0, y: 0 }, 5, 320);
    expect(pts).toHaveLength(5);
    for (const p of pts) expect(Math.atan2(p.y, p.x)).toBeLessThanOrEqual((75 * Math.PI) / 180 + 1e-9);
    for (let i = 1; i < pts.length; i++) expect(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)).toBeGreaterThan(60);
  });
  it("opens further rings for many points", () => {
    const pts = arc({ x: 0, y: 0 }, 25, 320);
    expect(pts).toHaveLength(25);
    const keys = new Set(pts.map((p) => `${Math.round(p.x)}:${Math.round(p.y)}`));
    expect(keys.size).toBe(25);
  });
});

describe("addEntities", () => {
  it("adds new cards with strings from the source card", () => {
    const b = addEntities(start(), "market:lpg", [seller(1), seller(2)], [edge(1), edge(2)]);
    expect(b.nodes.map((n) => n.id)).toEqual(["market:lpg", "seller:1", "seller:2"]);
    expect(b.strings).toHaveLength(2);
    expect(b.strings[0]).toMatchObject({ a: "market:lpg", b: "seller:1", label: "uluş 10,0%" });
  });

  it("is idempotent: the same expansion twice adds nothing", () => {
    const once = addEntities(start(), "market:lpg", [seller(1), seller(2)], [edge(1), edge(2)]);
    const twice = addEntities(once, "market:lpg", [seller(1), seller(2)], [edge(1), edge(2)]);
    expect(twice.nodes).toHaveLength(once.nodes.length);
    expect(twice.strings).toHaveLength(once.strings.length);
  });

  it("treats a reversed edge with the same label as the same string", () => {
    const once = addEntities(start(), "market:lpg", [seller(1)], [edge(1)]);
    const back = addEntities(once, "seller:1", [{ kind: "market", ref: "lpg", title: "", subtitle: "" }], [
      { a: "seller:1", b: "market:lpg", label: "uluş 10,0%" },
    ]);
    expect(back.strings).toHaveLength(1);
  });

  it("does not land new cards on existing ones", () => {
    let b = addEntities(start(), "market:lpg", [seller(1), seller(2), seller(3)], []);
    b = addEntities(b, "market:lpg", [seller(4), seller(5), seller(6)], []);
    for (let i = 0; i < b.nodes.length; i++)
      for (let j = i + 1; j < b.nodes.length; j++)
        expect(Math.hypot(b.nodes[i].x - b.nodes[j].x, b.nodes[i].y - b.nodes[j].y)).toBeGreaterThan(60);
  });

  it("places around the origin on an empty board", () => {
    const b = addEntities(empty(), null, [seller(1)], []);
    expect(b.nodes[0]).toMatchObject({ id: "seller:1", x: 0, y: 0, pinned: false });
  });

  it("skips edges whose ends are not on the board", () => {
    const b = addEntities(start(), "market:lpg", [seller(1)], [edge(1), edge(9)]);
    expect(b.strings).toHaveLength(1);
  });
});

describe("strings and nodes", () => {
  it("refuses self-loops and duplicates", () => {
    const b = addEntities(start(), "market:lpg", [seller(1)], []);
    expect(addString(b, "seller:1", "seller:1", "x").strings).toHaveLength(0);
    const one = addString(b, "seller:1", "market:lpg", "bir manzil");
    expect(one.strings).toHaveLength(1);
    expect(addString(one, "market:lpg", "seller:1", "bir manzil").strings).toHaveLength(1);
    expect(addString(one, "market:lpg", "seller:1", "bir guruh").strings).toHaveLength(2);
  });

  it("removing a card removes its strings", () => {
    const b = addEntities(start(), "market:lpg", [seller(1), seller(2)], [edge(1), edge(2)]);
    const r = removeNode(b, "seller:1");
    expect(r.nodes.map((n) => n.id)).toEqual(["market:lpg", "seller:2"]);
    expect(r.strings.map((s) => s.b)).toEqual(["seller:2"]);
  });

  it("moves and pins", () => {
    const b = togglePin(moveNode(start(), "market:lpg", 40, 50), "market:lpg");
    expect(b.nodes[0]).toMatchObject({ x: 40, y: 50, pinned: true });
  });

  it("adds, edits and removes notes", () => {
    const b = addNote(start(), "Narxni tekşiriş", 5, 6);
    const id = b.notes[0].id;
    expect(b.notes[0]).toMatchObject({ text: "Narxni tekşiriş", x: 5, y: 6 });
    expect(updateNote(b, id, { text: "Yangi" }).notes[0].text).toBe("Yangi");
    expect(removeNote(b, id).notes).toHaveLength(0);
  });
});

describe("findFree", () => {
  it("moves a point off an occupied card and keeps a free one", async () => {
    const { findFree } = await import("./board");
    const b = start();
    const p = findFree(b, { x: 15, y: 15 });
    expect(Math.abs(p.x) >= 240 || Math.abs(p.y) >= 100).toBe(true);
    expect(findFree(b, { x: 900, y: 900 })).toEqual({ x: 900, y: 900 });
  });
});
