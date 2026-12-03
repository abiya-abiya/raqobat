/* Estimated harm ("Taxminiy zarar") in so'm: how big numbers are written, and the counter's easing.
   The same rules as ziyrak/market/harm.py (`som`), so the page and the DOCX memo read alike. */

/** "2,3 mlrd söm", "850 mln söm", "12 mln söm", "40 ming söm", "300 söm". */
export function formatSom(x: number): string {
  const sizes: [number, string][] = [
    [1e9, "mlrd"],
    [1e6, "mln"],
    [1e3, "ming"],
  ];
  for (const [size, name] of sizes) {
    if (Math.abs(x) >= size) {
      const v = x / size;
      let text = Math.abs(v) >= 100 || (size === 1e6 && Math.abs(v) >= 10) ? v.toFixed(0) : v.toFixed(1);
      if (text.endsWith(".0")) text = text.slice(0, -2);
      return `${text.replace(".", ",")} ${name} söm`;
    }
  }
  return `${Math.round(x)} söm`;
}

/** Low, central and high as one line: "2,3 mlrd söm (1,9 – 2,8 mlrd söm)" would repeat the unit, so each is spelled out. */
export function formatRange(low: number, high: number): string {
  return `${formatSom(low)} – ${formatSom(high)}`;
}

/** Ease-out cubic from `from` to `to` at progress p in 0..1. */
export function tween(from: number, to: number, p: number): number {
  const t = Math.min(1, Math.max(0, p));
  return from + (to - from) * (1 - (1 - t) ** 3);
}

/** How long the counter takes to catch up with a new value: longer for bigger jumps, never slow. */
export function tweenMs(from: number, to: number): number {
  const rel = Math.abs(to - from) / Math.max(1, Math.abs(to), Math.abs(from));
  return Math.round(250 + 650 * Math.min(1, rel));
}

/** The running total of several markets on one day: the sum of their series at index `i` (missing ones count as 0). */
export function sumAt(series: (number[] | undefined)[], i: number): number {
  return series.reduce((acc, s) => acc + (s?.[i] ?? 0), 0);
}
