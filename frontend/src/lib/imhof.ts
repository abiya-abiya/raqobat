/* Pure helpers for the Imhof panel: number formats, the SVG paths of a sparkline and its baseline band,
   the alarm runs as day indexes, and the sentence a hover shows. No React in here, so it is easy to test. */
import type { ImhofScreen, RadarImhof, RadarImhofDriver } from "./types";
import { runs } from "../components/charts/scale";

export const SCREEN_ORDER: ImhofScreen[] = ["cv", "spread", "kurtosis", "skewness", "rel_distance"];

/** What each screen means, in a line, for the small multiples. */
export const SCREEN_HINT: Record<ImhofScreen, string> = {
  cv: "Narxlar tarqoqligi / örtaça narx. Kelişuvda pasayadi.",
  spread: "(Eng yuqori − eng past) / eng past narx. Kelişuvda pasayadi.",
  kurtosis: "Narxlar taqsimotining «uçliği». Kelişuvda ösadi.",
  skewness: "Taqsimotning bir tomonga qiyşiği. Qoplama narxlarda özgaradi.",
  rel_distance: "Eng past ikki narx orasidagi farq / qolganlarning tarqoqligi.",
};

const comma = (v: number, digits: number) => v.toFixed(digits).replace(".", ",").replace("-", "−");

/** CV with 3 decimals, spread as a percentage, the shape screens with 2 decimals; a gap is a dash. */
export function fmtScreen(key: ImhofScreen, v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  if (key === "spread") return `${comma(v * 100, 1)}%`;
  return comma(v, key === "cv" ? 3 : 2);
}

export const fmtProb = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${Math.round(v * 100)}%`);

/** True when the value lies outside the baseline band (a day with no band or no value is never outside). */
export function outsideBand(v: number | null, lo: number | null, hi: number | null): boolean {
  if (v === null || lo === null || hi === null) return false;
  return v < lo || v > hi;
}

type Scale = (v: number) => number;

/** SVG path of a line; a null is a gap, never a zero. */
export function linePath(values: (number | null)[], x: (i: number) => number, y: Scale): string {
  return runs(values)
    .map(([a, b]) => {
      let d = "";
      for (let i = a; i <= b; i++) d += `${i === a ? "M" : "L"}${x(i).toFixed(1)},${y(values[i] as number).toFixed(1)}`;
      return d;
    })
    .join("");
}

/** SVG path of the band between two lines, one closed shape per stretch where both are defined. */
export function bandPath(lo: (number | null)[], hi: (number | null)[], x: (i: number) => number, y: Scale): string {
  const both = lo.map((v, i) => (v !== null && hi[i] !== null ? v : null));
  return runs(both)
    .map(([a, b]) => {
      let d = "";
      for (let i = a; i <= b; i++) d += `${i === a ? "M" : "L"}${x(i).toFixed(1)},${y(hi[i] as number).toFixed(1)}`;
      for (let i = b; i >= a; i--) d += `L${x(i).toFixed(1)},${y(lo[i] as number).toFixed(1)}`;
      return `${d}Z`;
    })
    .join("");
}

/** The alarm runs as [first, last] day indexes of `days`; one that lies outside the shown days is dropped. */
export function alarmRanges(days: string[], alarms: { start: string; end: string }[]): [number, number][] {
  const out: [number, number][] = [];
  for (const a of alarms) {
    const from = days.findIndex((d) => d >= a.start);
    let to = -1;
    days.forEach((d, i) => {
      if (d <= a.end) to = i;
    });
    if (from >= 0 && to >= from) out.push([from, to]);
  }
  return out;
}

/** Value range of a sparkline: its values and its band, padded a little, never a zero-height range. */
export function sparkDomain(values: (number | null)[], lo: (number | null)[], hi: (number | null)[]): [number, number] {
  const all = [...values, ...lo, ...hi].filter((v): v is number => v !== null && Number.isFinite(v));
  if (!all.length) return [0, 1];
  let a = Math.min(...all);
  let b = Math.max(...all);
  if (a === b) [a, b] = [a - (Math.abs(a) || 1) * 0.2, b + (Math.abs(b) || 1) * 0.2];
  const pad = (b - a) * 0.08;
  return [a - pad, b + pad];
}

/** "Taqsimot uçligi: ... ; Narx tarqoqligi: ..." the two largest pushes of a day, in words. */
export function driverText(drivers: RadarImhofDriver[], max = 2): string {
  return drivers
    .slice(0, max)
    .map((d) => d.label.split(":")[0])
    .join(", ");
}

export interface DayReadout {
  day: string;
  probability: string;
  above: boolean;
  drivers: string;
  sellers: number;
  rows: { key: ImhofScreen; label: string; value: string; outside: boolean }[];
}

/** Everything the hover line shows for day `i`. */
export function dayReadout(res: RadarImhof, i: number): DayReadout {
  const p = res.probability[i];
  return {
    day: res.days[i],
    probability: fmtProb(p),
    above: p !== null && res.threshold !== null && p >= res.threshold,
    drivers: driverText(res.drivers[i] ?? []),
    sellers: res.sellers[i],
    rows: SCREEN_ORDER.map((key) => {
      const col = res.screens[key];
      return {
        key,
        label: col.label,
        value: fmtScreen(key, col.value[i]),
        outside: outsideBand(col.value[i], col.base_lo[i], col.base_hi[i]),
      };
    }),
  };
}

/** The day the headline reads by default: the last one with sellers. Days after it carry deals only (no lots),
 *  so reading them would show "0 ta sotuvçi" and empty screens. Null for no days. */
export function lastReadable(sellers: readonly number[]): number | null {
  if (!sellers.length) return null;
  for (let i = sellers.length - 1; i >= 0; i--) if (sellers[i] > 0) return i;
  return sellers.length - 1;
}
