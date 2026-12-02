/* Small numeric helpers for the hand-built SVG charts: scales, ticks, gaps and Uzbek number formats. */

export type Scale = (v: number) => number;

/** A linear map from `domain` to `range`. A zero-width domain maps to the middle of the range. */
export function linear([d0, d1]: [number, number], [r0, r1]: [number, number]): Scale {
  if (d1 === d0) return () => (r0 + r1) / 2;
  const k = (r1 - r0) / (d1 - d0);
  return (v) => r0 + (v - d0) * k;
}

function niceStep(raw: number): number {
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return nice * mag;
}

/** Round tick values covering [min, max] in roughly `count` steps; the ends are ticks too. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) {
    const pad = Math.abs(min) || 1;
    [min, max] = [min - pad * 0.2, max + pad * 0.2];
  }
  const step = niceStep((max - min) / Math.max(1, count));
  const digits = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  const round = (v: number) => Number(v.toFixed(digits));
  const out: number[] = [];
  const first = Math.floor(min / step + 1e-9);
  const last = Math.ceil(max / step - 1e-9);
  for (let i = first; i <= last; i++) out.push(round(i * step));
  return out;
}

/** Index ranges [from, to] of consecutive defined values: a null is a gap in the line, never a zero. */
export function runs(values: readonly (number | null | undefined)[]): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  values.forEach((v, i) => {
    const has = v !== null && v !== undefined && Number.isFinite(v);
    if (has && start < 0) start = i;
    if (!has && start >= 0) {
      out.push([start, i - 1]);
      start = -1;
    }
  });
  if (start >= 0) out.push([start, values.length - 1]);
  return out;
}

/** [min, max] over every defined value of every series, or null when there is none. */
export function extent(series: readonly (readonly (number | null | undefined)[])[]): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series)
    for (const v of s) {
      if (v === null || v === undefined || !Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  return lo === Infinity ? null : [lo, hi];
}

/** The index of `n` evenly spaced positions from x0 to x1 that lies closest to `x`. */
export function nearest(x: number, x0: number, x1: number, n: number): number {
  if (n <= 1) return 0;
  const i = Math.round(((x - x0) / (x1 - x0)) * (n - 1));
  return Math.min(n - 1, Math.max(0, i));
}

const dec = (v: number, digits: number) => v.toFixed(digits).replace(/\.?0+$/, "").replace(".", ",");
const grouped = (v: number) => Math.round(v).toLocaleString("en-US").replace(/,/g, " ");

/** 950 · 9 500 · 12,4 ming · 3,25 mln · 1,2 mlrd */
export function compact(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1e9) return `${sign}${dec(a / 1e9, 2)} mlrd`;
  if (a >= 1e6) return `${sign}${dec(a / 1e6, 2)} mln`;
  if (a >= 1e4) return `${sign}${dec(a / 1e3, 1)} ming`;
  if (a >= 100 || Number.isInteger(a)) return `${sign}${grouped(a)}`;
  return `${sign}${dec(a, 2)}`;
}

/** A full value for tooltips and tables: 12 450 or 0,93. */
export function full(v: number): string {
  return Math.abs(v) >= 100 ? grouped(v) : dec(v, 2) || "0";
}

/** +12,3% · −5,0% (a true minus sign, one decimal). */
export function signedPct(v: number): string {
  const s = (Math.abs(v) * 100).toFixed(1).replace(".", ",");
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${s}%`;
}

/** "2026-10-07" -> "07.10" */
export function dayLabel(iso: string): string {
  const [, m, d] = iso.split("-");
  return d && m ? `${d}.${m}` : iso;
}
