import { describe, expect, it } from "vitest";
import type { Board, EntityRef } from "../../lib/types";
import { addEntities, addNote, addString, addTied, arc, moveNode, nodeId, removeNode, removeNote, togglePin, updateNote } from "./board";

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

  it("keeps the direction of a directed string and treats the other way round as another string", () => {
    const b = addEntities(start(), "market:lpg", [seller(1), seller(2)], []);
    const one = addString(b, "seller:1", "seller:2", "ergaşadi · ~1 kun · 6 marta", true);
    expect(one.strings[0]).toMatchObject({ a: "seller:1", b: "seller:2", directed: true });
    expect(addString(one, "seller:1", "seller:2", "ergaşadi · ~1 kun · 6 marta", true).strings).toHaveLength(1);
    expect(addString(one, "seller:2", "seller:1", "ergaşadi · ~1 kun · 6 marta", true).strings).toHaveLength(2);
    expect(addString(b, "seller:1", "seller:2", "bir manzil").strings[0]).not.toHaveProperty("directed");
  });

  it("passes the direction of expansion edges on to the board", () => {
    const b = addEntities(start(), "market:lpg", [seller(1)], [{ a: "seller:1", b: "market:lpg", label: "ergaşadi", directed: true }]);
    expect(b.strings[0]).toMatchObject({ a: "seller:1", b: "market:lpg", directed: true });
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

describe("placing cards", () => {
  it("addAt puts a new card at a free spot near the drop point and skips one already there", async () => {
    const { addAt } = await import("./board");
    const b = addAt(start(), seller(1), { x: 10, y: 10 });
    const n = b.nodes.find((x) => x.id === "seller:1")!;
    expect(Math.abs(n.x) >= 240 || Math.abs(n.y) >= 125).toBe(true);
    expect(addAt(b, seller(1), { x: 900, y: 900 })).toBe(b);
    expect(addAt(b, seller(2), { x: 900, y: 900 }).nodes.at(-1)).toMatchObject({ id: "seller:2", x: 900, y: 900 });
  });

  it("addCustom makes an own card that takes strings and can be edited", async () => {
    const { addCustom, updateCustom } = await import("./board");
    const b = addCustom(start(), "person", { x: 600, y: 0 });
    const c = b.nodes.at(-1)!;
    expect(c).toMatchObject({ kind: "custom", ctype: "person", title: "", text: "", x: 600, y: 0 });
    expect(c.id).toBe(`custom:${c.ref}`);
    const linked = addString(b, c.id, "market:lpg", "rahbari");
    expect(linked.strings).toHaveLength(1);
    const edited = updateCustom(linked, c.id, { title: "Namuna şaxs", ctype: "address" });
    expect(edited.nodes.at(-1)).toMatchObject({ title: "Namuna şaxs", ctype: "address" });
  });
});

describe("mergeBoards (a save refused because another tab saved first)", () => {
  it("keeps both tabs' additions, this tab's moves and removals, and drops strings left without an end", async () => {
    const { mergeBoards } = await import("./board");
    const base = addString(addEntities(start(), "market:lpg", [seller(1), seller(2)], [edge(1), edge(2)]), "seller:1", "seller:2", "bir manzil");
    // this tab: moves seller 1, removes seller 2, adds a note
    const local = addNote(moveNode(removeNode(base, "seller:2"), "seller:1", 500, 500), "mening izohim", 0, 300);
    // the other tab: adds seller 3, edits the market position
    const remote = moveNode(addEntities(base, "market:lpg", [seller(3)], [edge(3)]), "market:lpg", 40, 40);
    const m = mergeBoards(base, local, remote);
    expect(m.nodes.map((n) => n.id).sort()).toEqual(["market:lpg", "seller:1", "seller:3"]);
    expect(m.nodes.find((n) => n.id === "seller:1")).toMatchObject({ x: 500, y: 500 });
    expect(m.nodes.find((n) => n.id === "market:lpg")).toMatchObject({ x: 40, y: 40 });
    expect(m.notes.map((n) => n.text)).toEqual(["mening izohim"]);
    expect(m.strings.every((s) => m.nodes.some((n) => n.id === s.a) && m.nodes.some((n) => n.id === s.b))).toBe(true);
    expect(m.strings.some((s) => s.b === "seller:3")).toBe(true);
  });

  it("is the remote board when this tab changed nothing", async () => {
    const { mergeBoards } = await import("./board");
    const base = start();
    const remote = addNote(base, "boşqa oyna", 0, 0);
    expect(mergeBoards(base, base, remote)).toEqual(remote);
  });
});

describe("addTied", () => {
  it("puts a market's seller on the board tied to the market with its share", () => {
    const b = addTied(start(), seller(7), { x: 320, y: 0 }, [edge(7)]);
    expect(b.nodes.map((n) => n.id)).toEqual(["market:lpg", "seller:7"]);
    expect(b.strings).toEqual([expect.objectContaining({ a: "market:lpg", b: "seller:7", label: "uluş 10,0%" })]);
  });
  it("keeps a card already on the board in place and only adds the missing string", () => {
    const placed = addTied(start(), seller(7), { x: 500, y: 200 });
    const again = addTied(placed, seller(7), { x: 0, y: 900 }, [edge(7)]);
    expect(again.nodes).toHaveLength(2);
    expect(again.nodes[1]).toMatchObject({ x: 500, y: 200 });
    expect(again.strings).toHaveLength(1);
    expect(addTied(again, seller(7), { x: 0, y: 0 }, [edge(7)])).toBe(again);
  });
  it("drops a string whose other end is not on the board", () => {
    const b = addTied(empty(), seller(7), { x: 0, y: 0 }, [edge(7)]);
    expect(b.nodes).toHaveLength(1);
    expect(b.strings).toEqual([]);
  });
});
