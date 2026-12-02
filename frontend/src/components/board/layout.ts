export interface Point {
  x: number;
  y: number;
}

/** Items on a circle (or an arc, angles in degrees, 0 = up, clockwise). */
export function radialLayout(
  center: Point,
  ids: string[],
  r: number,
  arc: { from: number; to: number } = { from: 0, to: 360 },
): Record<string, Point> {
  const out: Record<string, Point> = {};
  const full = Math.abs(arc.to - arc.from) >= 360;
  const n = ids.length;
  ids.forEach((id, i) => {
    const t = n === 1 ? 0.5 : full ? i / n : i / (n - 1);
    const deg = n === 1 && !full ? (arc.from + arc.to) / 2 : arc.from + (arc.to - arc.from) * t;
    const rad = ((deg - 90) * Math.PI) / 180;
    out[id] = { x: center.x + r * Math.cos(rad), y: center.y + r * Math.sin(rad) };
  });
  return out;
}

/** Columns left to right; each column is centred on the tallest one. */
export function columnLayout(columns: string[][], gap: { gapX: number; gapY: number }): Record<string, Point> {
  const out: Record<string, Point> = {};
  const tallest = Math.max(0, ...columns.map((c) => c.length - 1));
  columns.forEach((col, ci) => {
    const offset = ((tallest - (col.length - 1)) * gap.gapY) / 2;
    col.forEach((id, ri) => {
      out[id] = { x: ci * gap.gapX, y: offset + ri * gap.gapY };
    });
  });
  return out;
}

/** A small, stable rotation per card so the board looks pinned by hand. */
export function tilt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 301) - 150) / 100;
}
