/* Geometry of the price-leadership graph: sellers in columns by how far down a chain of followers they
   sit (leaders on the left), arrows from leader to follower trimmed to the node borders, and the
   timeline x of an event day. Pure functions, in SVG units. */
import type { LeaderEdge } from "../../lib/types";
import { arrowHead } from "../tergov/arrow";
import type { Pt } from "../tergov/arrow";

export interface Placed {
  name: string;
  x: number;
  y: number;
  depth: number;
}

/** Longest chain of leaders above each seller (0 for a seller nobody in the graph leads it), capped so a
    cycle (A follows B follows A) cannot run away. */
export function depths(edges: Pick<LeaderEdge, "leader" | "follower">[], cap = 3): Map<string, number> {
  const d = new Map<string, number>();
  for (const e of edges) {
    d.set(e.leader, 0);
    d.set(e.follower, 0);
  }
  for (let pass = 0; pass < d.size; pass++) {
    let changed = false;
    for (const e of edges) {
      const next = Math.min(cap, (d.get(e.leader) ?? 0) + 1);
      if (next > (d.get(e.follower) ?? 0)) {
        d.set(e.follower, next);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return d;
}

/** Sellers of the edges placed in columns by depth, spread evenly down each column, strongest leaders first. */
export function layout(edges: LeaderEdge[], w: number, h: number, pad = 56): Placed[] {
  const depth = depths(edges);
  const lead = new Map<string, number>();
  for (const e of edges) lead.set(e.leader, (lead.get(e.leader) ?? 0) + e.strength);
  const cols = Math.max(0, ...depth.values()) + 1;
  const out: Placed[] = [];
  for (let c = 0; c < cols; c++) {
    const names = [...depth].filter(([, v]) => v === c).map(([n]) => n);
    names.sort((a, b) => (lead.get(b) ?? 0) - (lead.get(a) ?? 0) || a.localeCompare(b));
    names.forEach((name, i) => {
      out.push({
        name,
        depth: c,
        x: cols === 1 ? w / 2 : pad + (c * (w - 2 * pad)) / (cols - 1),
        y: ((i + 0.5) * h) / names.length,
      });
    });
  }
  return out;
}

export interface Arrow {
  from: Pt;
  to: Pt;
  head: [Pt, Pt, Pt] | null;
  /** the line stops short of the arrowhead's base so the two do not overlap */
  lineEnd: Pt;
}

/** A line from one node circle to another, trimmed to both borders, with the arrowhead at `b`. */
export function arrow(a: Pt, b: Pt, ra: number, rb: number, headSize = 11): Arrow | null {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len <= ra + rb + 1) return null;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const from = { x: a.x + ux * ra, y: a.y + uy * ra };
  const to = { x: b.x - ux * rb, y: b.y - uy * rb };
  return { from, to, head: arrowHead(to, from, headSize), lineEnd: { x: to.x - ux * (headSize - 1), y: to.y - uy * (headSize - 1) } };
}

/** Stroke width of an edge by its strength (0..1). */
export const strokeFor = (strength: number) => 1.5 + 4.5 * Math.min(1, Math.max(0, strength));

/** x of an ISO day on a timeline of `days`, between `x0` and `x1`; -1 for a day outside the list. */
export function dayX(days: string[], iso: string, x0: number, x1: number): number {
  const i = days.indexOf(iso);
  if (i < 0) return -1;
  return days.length < 2 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (days.length - 1);
}
