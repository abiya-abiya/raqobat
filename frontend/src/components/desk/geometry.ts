/* Shapes of desk strings, and where a string's scissors go. Pure functions, in flow units. */

export interface Box {
  /** centre */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface StringGeometry {
  path: string;
  /** where the article label sits */
  label: Point;
  /** the point of the string nearest to p, and the unit normal of the string there */
  nearest: (p: Point) => Point & { nx: number; ny: number };
  /** a point along a curved string, u from 0 (source) to 1 (target) */
  at?: (u: number) => Point;
}

const SPOTS = [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78];

/** Where a string's label can sit without covering another card: the middle when it is free, else the
    nearest free point along the string, else the middle. */
export function placeLabel(g: StringGeometry, avoid: Box[], label: { w: number; h: number }, gap = 8): Point {
  if (!g.at) return g.label;
  const free = (p: Point) =>
    avoid.every((b) => Math.abs(p.x - b.x) >= (b.w + label.w) / 2 + gap || Math.abs(p.y - b.y) >= (b.h + label.h) / 2 + gap);
  for (const u of SPOTS) {
    const p = g.at(u);
    if (free(p)) return p;
  }
  return g.label;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, Math.min(lo, hi)), Math.max(lo, hi));

function nearestOf(pieces: ((p: Point) => Point & { nx: number; ny: number })[]) {
  return (p: Point) =>
    pieces.map((piece) => piece(p)).reduce((best, q) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best));
}

/** A sagging curve between two card centres, or, for a tree branch, a bus-line elbow: from the
    bottom of the upper card to the top of the lower one ("elbow"), or from the right side of the left
    card to the left side of the right one ("elbow-right"), when the cards are far enough apart. */
/** Where a ray from the box's centre towards `to` leaves the box. */
function exitPoint(b: Box, to: Point): Point {
  const dx = to.x - b.x;
  const dy = to.y - b.y;
  const k = Math.min(dx ? b.w / 2 / Math.abs(dx) : Infinity, dy ? b.h / 2 / Math.abs(dy) : Infinity);
  return Number.isFinite(k) && k < 1 ? { x: b.x + dx * k, y: b.y + dy * k } : { x: b.x, y: b.y };
}

/** `trim`: a curve starts and ends at the card borders instead of the centres, so it never shows through
    a card face; overlapping cards keep the centres. */
export function stringGeometry(
  s: Box,
  t: Box,
  shape: "curve" | "elbow" | "elbow-right" = "curve",
  opts: { trim?: boolean } = {},
): StringGeometry {
  if (shape === "elbow-right" && Math.abs(t.x - s.x) > (s.w + t.w) / 2 + 24) {
    const [a, b] = s.x < t.x ? [s, t] : [t, s];
    const x1 = a.x + a.w / 2;
    const x2 = b.x - b.w / 2;
    const xm = x1 + Math.min(44, (x2 - x1) / 2);
    const dy = b.y - a.y;
    const r = Math.min(14, Math.abs(dy) / 2, (xm - x1) / 2, (x2 - xm) / 2);
    const k = Math.sign(dy);
    const path =
      Math.abs(dy) < 1
        ? `M${x1} ${a.y} H ${x2}`
        : `M${x1} ${a.y} H ${xm - r} Q ${xm} ${a.y} ${xm} ${a.y + k * r} V ${b.y - k * r} Q ${xm} ${b.y} ${xm + r} ${b.y} H ${x2}`;
    return {
      path,
      label: { x: (xm + x2) / 2, y: b.y },
      nearest: nearestOf([
        (p) => ({ x: clamp(p.x, x1, xm), y: a.y, nx: 0, ny: 1 }),
        (p) => ({ x: xm, y: clamp(p.y, a.y, b.y), nx: 1, ny: 0 }),
        (p) => ({ x: clamp(p.x, xm, x2), y: b.y, nx: 0, ny: 1 }),
      ]),
    };
  }
  if (shape === "elbow" && Math.abs(t.y - s.y) > (s.h + t.h) / 2 + 24) {
    const [a, b] = s.y < t.y ? [s, t] : [t, s];
    const y1 = a.y + a.h / 2;
    const y2 = b.y - b.h / 2;
    const ym = y1 + Math.min(44, (y2 - y1) / 2);
    const dx = b.x - a.x;
    const r = Math.min(14, Math.abs(dx) / 2, (ym - y1) / 2, (y2 - ym) / 2);
    const k = Math.sign(dx);
    const path =
      Math.abs(dx) < 1
        ? `M${a.x} ${y1} V ${y2}`
        : `M${a.x} ${y1} V ${ym - r} Q ${a.x} ${ym} ${a.x + k * r} ${ym} H ${b.x - k * r} Q ${b.x} ${ym} ${b.x} ${ym + r} V ${y2}`;
    return {
      path,
      label: { x: b.x, y: (ym + y2) / 2 },
      nearest: nearestOf([
        (p) => ({ x: a.x, y: clamp(p.y, y1, ym), nx: 1, ny: 0 }),
        (p) => ({ x: clamp(p.x, a.x, b.x), y: ym, nx: 0, ny: 1 }),
        (p) => ({ x: b.x, y: clamp(p.y, ym, y2), nx: 1, ny: 0 }),
      ]),
    };
  }
  const len = Math.hypot(t.x - s.x, t.y - s.y);
  const c = { x: (s.x + t.x) / 2, y: (s.y + t.y) / 2 + Math.min(46, len * 0.09) };
  const apart = Math.abs(t.x - s.x) > (s.w + t.w) / 2 || Math.abs(t.y - s.y) > (s.h + t.h) / 2;
  if (opts.trim && apart) {
    const a = exitPoint(s, c);
    const b = exitPoint(t, c);
    s = { ...s, x: a.x, y: a.y };
    t = { ...t, x: b.x, y: b.y };
  }
  const at = (u: number) => ({
    x: (1 - u) * (1 - u) * s.x + 2 * (1 - u) * u * c.x + u * u * t.x,
    y: (1 - u) * (1 - u) * s.y + 2 * (1 - u) * u * c.y + u * u * t.y,
  });
  return {
    path: `M${s.x} ${s.y} Q ${c.x} ${c.y} ${t.x} ${t.y}`,
    label: at(0.5),
    at,
    nearest: (p) => {
      const dist = (u: number) => {
        const q = at(u);
        return Math.hypot(q.x - p.x, q.y - p.y);
      };
      let best = 0;
      for (let i = 1; i <= 64; i++) if (dist(i / 64) < dist(best)) best = i / 64;
      for (let i = -16; i <= 16; i++) {
        const u = Math.min(1, Math.max(0, best + i / 1024));
        if (dist(u) < dist(best)) best = u;
      }
      const dx = 2 * (1 - best) * (c.x - s.x) + 2 * best * (t.x - c.x);
      const dy = 2 * (1 - best) * (c.y - s.y) + 2 * best * (t.y - c.y);
      const l = Math.hypot(dx, dy) || 1;
      return { ...at(best), nx: -dy / l, ny: dx / l };
    },
  };
}

/** Screen-pixel shift of the scissors from their anchor on the string: along the normal, on the
    side facing `towards` (the middle of the view), clear of the button's own size, of the label
    when the anchor is the label, and of the string's hit line by `gap`. */
export function scissorsOffset(
  n: { nx: number; ny: number },
  at: Point,
  towards: Point,
  button: { w: number; h: number },
  label?: { w: number; h: number },
  gap = 16,
): { dx: number; dy: number } {
  let { nx, ny } = n;
  if (nx * (towards.x - at.x) + ny * (towards.y - at.y) < 0) {
    nx = -nx;
    ny = -ny;
  }
  const half = (w: number, h: number) => (Math.abs(nx) * w) / 2 + (Math.abs(ny) * h) / 2;
  const d = half(button.w, button.h) + (label ? half(label.w, label.h) : 0) + gap;
  return { dx: nx * d, dy: ny * d };
}
