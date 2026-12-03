/* The arrowhead of a directed string: a small filled triangle whose tip sits on the end of the string,
   turned along the string's last stretch. Pure geometry, in flow units. */

export interface Pt {
  x: number;
  y: number;
}

/** Points "tip left right" of a triangle `size` long and `size * 0.75` wide, pointing from `before` to `tip`.
    Null when the two points coincide (no direction to point in). */
export function arrowHead(tip: Pt, before: Pt, size = 12): [Pt, Pt, Pt] | null {
  const dx = tip.x - before.x;
  const dy = tip.y - before.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  const ux = dx / len;
  const uy = dy / len;
  const bx = tip.x - ux * size;
  const by = tip.y - uy * size;
  const w = size * 0.375;
  return [tip, { x: bx - uy * w, y: by + ux * w }, { x: bx + uy * w, y: by - ux * w }];
}

export const headPoints = (h: [Pt, Pt, Pt]) => h.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
