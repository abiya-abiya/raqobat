/* The investigation board as plain data: cards (entities by reference), red strings and notes.
   Every function returns a new board, so React state and autosave can compare by reference. */
import type { Board, BoardEdge, BoardNode, CustomType, EntityKind, EntityRef } from "../../lib/types";

export const CARD_W = 240; // a card's footprint on the board, for placement
export const CARD_H = 125;
const STEP = 135; // vertical spacing of cards in one fan, just over a card with its chip row
const PER_RING = 7;
const RING_GAP = 300;
const MAX_ANGLE = (74 * Math.PI) / 180; // a fan stays within ±74°, under the 150° limit

export const nodeId = (kind: EntityKind, ref: string) => `${kind}:${ref}`;

type Point = { x: number; y: number };

/** `n` places fanned out to the right of `center`, rings of up to 7 cards, one card height apart. */
export function arc(center: Point, n: number, radius: number): Point[] {
  const out: Point[] = [];
  for (let ring = 0; out.length < n; ring++) {
    const count = Math.min(PER_RING, n - out.length);
    const half = ((count - 1) / 2) * STEP;
    const r = Math.max(radius + ring * RING_GAP, half / Math.sin(MAX_ANGLE));
    for (let i = 0; i < count; i++) {
      const dy = i * STEP - half;
      out.push({ x: center.x + Math.sqrt(r * r - dy * dy), y: center.y + dy });
    }
  }
  return out;
}

const overlaps = (a: Point, b: Point) => Math.abs(a.x - b.x) < CARD_W && Math.abs(a.y - b.y) < CARD_H;

function freeSpot(p: Point, taken: Point[]): Point {
  let spot = p;
  for (let i = 0; i < 60 && taken.some((t) => overlaps(spot, t)); i++) spot = { x: spot.x, y: spot.y + STEP };
  return spot;
}

/** The nearest spot at or below `p` where a card or note does not sit on another. */
export const findFree = (board: Board, p: Point): Point => freeSpot(p, [...board.nodes, ...board.notes]);

const samePair = (s: { a: string; b: string; label: string; directed?: boolean }, a: string, b: string, label: string, directed = false) =>
  s.label === label && ((s.a === a && s.b === b) || (!directed && !s.directed && s.a === b && s.b === a));

const stringId = (a: string, b: string, label: string) => `s:${a}|${b}|${label}`;

/** Put expansion results on the board beside `from`, skipping cards already there, and tie the strings. */
export function addEntities(board: Board, from: string | null, items: EntityRef[], edges: BoardEdge[]): Board {
  const have = new Set(board.nodes.map((n) => n.id));
  const fresh = items.filter((it, i) => {
    const id = nodeId(it.kind, it.ref);
    return !have.has(id) && items.findIndex((x) => nodeId(x.kind, x.ref) === id) === i;
  });
  const source = board.nodes.find((n) => n.id === from);
  const center = source ?? { x: 0, y: 0 };
  const taken: Point[] = [...board.nodes, ...board.notes];
  const spots = source || board.nodes.length ? arc(center, fresh.length, 320) : [{ x: 0, y: 0 }, ...arc(center, fresh.length - 1, 320)];
  const nodes: BoardNode[] = [...board.nodes];
  fresh.forEach((it, i) => {
    const spot = freeSpot(spots[i], taken);
    taken.push(spot);
    nodes.push({ id: nodeId(it.kind, it.ref), kind: it.kind, ref: it.ref, x: Math.round(spot.x), y: Math.round(spot.y), pinned: false });
  });
  let next: Board = { ...board, nodes };
  for (const e of edges) next = addString(next, e.a, e.b, e.label, e.directed);
  return next;
}

/** A red string between two cards on the board; no self-loops, no second string with the same label.
    `directed`: an arrow from a to b; it does not match the same label the other way round. */
export function addString(board: Board, a: string, b: string, label: string, directed = false): Board {
  const ids = new Set(board.nodes.map((n) => n.id));
  const text = label.trim();
  if (a === b || !ids.has(a) || !ids.has(b) || board.strings.some((s) => samePair(s, a, b, text, directed))) return board;
  const str = { id: stringId(a, b, text), a, b, label: text, ...(directed ? { directed: true } : {}) };
  return { ...board, strings: [...board.strings, str] };
}

export const removeString = (board: Board, id: string): Board => ({
  ...board,
  strings: board.strings.filter((s) => s.id !== id),
});

export const removeNode = (board: Board, id: string): Board => ({
  ...board,
  nodes: board.nodes.filter((n) => n.id !== id),
  strings: board.strings.filter((s) => s.a !== id && s.b !== id),
});

export const moveNode = (board: Board, id: string, x: number, y: number): Board => ({
  ...board,
  nodes: board.nodes.map((n) => (n.id === id ? { ...n, x: Math.round(x), y: Math.round(y) } : n)),
});

export const togglePin = (board: Board, id: string): Board => ({
  ...board,
  nodes: board.nodes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)),
});

let noteSeq = 0;
const noteId = () => `n${Date.now().toString(36)}${(noteSeq++).toString(36)}`;

export const addNote = (board: Board, text: string, x: number, y: number): Board => ({
  ...board,
  notes: [...board.notes, { id: noteId(), text, x: Math.round(x), y: Math.round(y) }],
});

export const updateNote = (board: Board, id: string, patch: Partial<{ text: string; x: number; y: number }>): Board => ({
  ...board,
  notes: board.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
});

export const removeNote = (board: Board, id: string): Board => ({
  ...board,
  notes: board.notes.filter((n) => n.id !== id),
});

/** Put one entity on the board where it was dropped (or the nearest free spot); a card already there stays. */
export function addAt(board: Board, item: EntityRef, p: Point): Board {
  const id = nodeId(item.kind, item.ref);
  if (board.nodes.some((n) => n.id === id)) return board;
  const spot = findFree(board, p);
  return { ...board, nodes: [...board.nodes, { id, kind: item.kind, ref: item.ref, x: Math.round(spot.x), y: Math.round(spot.y), pinned: false }] };
}

/** One entity placed like `addAt`, then tied with its strings (say, market to seller with the share).
    A card already on the board stays where it is and only gains the strings it lacks. */
export function addTied(board: Board, item: EntityRef, p: Point, edges: BoardEdge[] = []): Board {
  let next = addAt(board, item, p);
  for (const e of edges) next = addString(next, e.a, e.b, e.label, e.directed);
  return next;
}

let customSeq = 0;

/** An own card (person, address, document, fact): empty, ready to be named in the right pane. */
export function addCustom(board: Board, ctype: CustomType, p: Point): Board {
  const ref = `${Date.now().toString(36)}${(customSeq++).toString(36)}`;
  const spot = findFree(board, p);
  return {
    ...board,
    nodes: [...board.nodes, { id: `custom:${ref}`, kind: "custom", ref, x: Math.round(spot.x), y: Math.round(spot.y), pinned: false, title: "", text: "", ctype }],
  };
}

export const updateCustom = (board: Board, id: string, patch: Partial<{ title: string; text: string; ctype: CustomType }>): Board => ({
  ...board,
  nodes: board.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
});

/** Three-way merge by id: start from `remote` (saved by another tab), then replay what this tab did since
    `base` (the last board both agreed on): its additions, edits and removals. Strings whose card is gone drop. */
export function mergeBoards(base: Board, local: Board, remote: Board): Board {
  const merge = <T extends { id: string }>(b: T[], l: T[], r: T[]): T[] => {
    const before = new Map(b.map((x) => [x.id, JSON.stringify(x)]));
    const mine = new Map(l.map((x) => [x.id, x]));
    const out = new Map(r.map((x) => [x.id, x]));
    for (const id of before.keys()) if (!mine.has(id)) out.delete(id); // removed here
    for (const [id, x] of mine) {
      const was = before.get(id);
      if (was === undefined || was !== JSON.stringify(x)) out.set(id, x); // added or changed here
    }
    return [...out.values()];
  };
  const nodes = merge(base.nodes, local.nodes, remote.nodes);
  const ids = new Set(nodes.map((n) => n.id));
  const strings = merge(base.strings, local.strings, remote.strings).filter((s) => ids.has(s.a) && ids.has(s.b));
  return { nodes, strings, notes: merge(base.notes, local.notes, remote.notes) };
}
