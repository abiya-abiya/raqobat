/* Pure geometry of the price lane: where each seller sits between two day frames, and which sellers
   share one price. Kept apart from the SVG so it can be tested. */
import type { ReplayFrame } from "../../lib/types";

export interface LaneDot {
  id: number;
  /** price at the playhead (interpolated between two days) */
  price: number;
  offered: number;
  /** 0..1: a seller that opens or closes its lot fades instead of jumping */
  alpha: number;
  /** earlier prices, oldest first, at most `trail` whole days before the floor day */
  trail: number[];
}

/** Sellers' positions at a fractional day index; trails hold the last whole days. */
export function interpolate(frames: readonly ReplayFrame[], pos: number, trail = 3): LaneDot[] {
  if (!frames.length) return [];
  const last = frames.length - 1;
  const p = Math.min(Math.max(pos, 0), last);
  const i0 = Math.floor(p + 1e-9);
  const i1 = Math.min(last, i0 + 1);
  const t = i1 === i0 ? 0 : p - i0;
  const at = (i: number) => new Map(frames[i].sellers.map((s) => [s.id, s]));
  const a = at(i0);
  const b = at(i1);
  const ids = new Set([...a.keys(), ...b.keys()]);
  const dots: LaneDot[] = [];
  for (const id of ids) {
    const s0 = a.get(id);
    const s1 = b.get(id);
    let price: number;
    let offered: number;
    let alpha: number;
    if (s0 && s1) {
      price = s0.price + (s1.price - s0.price) * t;
      offered = s0.offered + (s1.offered - s0.offered) * t;
      alpha = 1;
    } else if (s0) {
      price = s0.price;
      offered = s0.offered;
      alpha = 1 - t;
    } else {
      price = s1!.price;
      offered = s1!.offered;
      alpha = t;
    }
    if (alpha <= 0.02) continue;
    const tr: number[] = [];
    for (let k = trail; k >= 1; k--) {
      const f = frames[i0 - k];
      const sp = f?.sellers.find((x) => x.id === id);
      if (sp) tr.push(sp.price);
    }
    dots.push({ id, price, offered, alpha, trail: tr });
  }
  return dots;
}

export interface PriceGroup {
  ids: number[];
  low: number;
  high: number;
}

/** 3+ sellers within ±0.5% of the lowest price of the group; each seller belongs to one group. */
export function sameFrame(prices: readonly { id: number; price: number }[], tol = 0.005, min = 3): PriceGroup[] {
  const sorted = [...prices].sort((x, y) => x.price - y.price);
  const out: PriceGroup[] = [];
  let i = 0;
  while (i < sorted.length) {
    const low = sorted[i].price;
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1].price <= low * (1 + tol) + 1e-9) j++;
    if (j - i + 1 >= min) {
      out.push({ ids: sorted.slice(i, j + 1).map((s) => s.id), low, high: sorted[j].price });
      i = j + 1;
    } else i++;
  }
  return out;
}

/** The axis of a whole window: min and max seller price, padded, so the lane never rescales while playing. */
export function priceRange(frames: readonly ReplayFrame[], pad = 0.04): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const f of frames)
    for (const s of f.sellers) {
      lo = Math.min(lo, s.price);
      hi = Math.max(hi, s.price);
      if (f.index !== null) {
        lo = Math.min(lo, f.index);
        hi = Math.max(hi, f.index);
      }
    }
  if (!Number.isFinite(lo)) return null;
  const span = hi - lo || Math.abs(hi) * 0.02 || 1;
  return [lo - span * pad, hi + span * pad];
}

/** One stable row per seller, ordered by median price, so a dot only ever moves sideways. */
export function rowOrder(frames: readonly ReplayFrame[]): number[] {
  const prices = new Map<number, number[]>();
  for (const f of frames) for (const s of f.sellers) (prices.get(s.id) ?? prices.set(s.id, []).get(s.id)!).push(s.price);
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  return [...prices.entries()].sort((a, b) => median(a[1]) - median(b[1]) || a[0] - b[0]).map(([id]) => id);
}

/** Which sellers get a row when a market has many: everyone in an event of the window (alerts first), then the
    largest by volume offered over the window, up to `max`; the rest are counted, not drawn. */
export function focusRows(
  frames: readonly ReplayFrame[],
  events: readonly { sellers: readonly number[]; alert: boolean }[],
  max: number,
): { shown: number[]; hidden: number } {
  const volume = new Map<number, number>();
  for (const f of frames) for (const s of f.sellers) volume.set(s.id, (volume.get(s.id) ?? 0) + s.offered);
  const rank = new Map<number, number>();
  for (const e of events) for (const id of e.sellers) if (volume.has(id)) rank.set(id, Math.max(rank.get(id) ?? 0, e.alert ? 2 : 1));
  const ids = [...volume.keys()].sort((a, b) => (rank.get(b) ?? 0) - (rank.get(a) ?? 0) || volume.get(b)! - volume.get(a)! || a - b);
  return { shown: ids.slice(0, max), hidden: Math.max(0, ids.length - max) };
}
