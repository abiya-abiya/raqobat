import { describe, expect, it } from "vitest";
import type { ReplayFrame } from "../../lib/types";
import { interpolate, priceRange, rowOrder, sameFrame } from "./lane";

const frame = (day: string, sellers: [number, number, number?][]): ReplayFrame => ({
  day,
  index: null,
  volume: null,
  deal_price: null,
  sellers: sellers.map(([id, price, offered = 10]) => ({ id, price, offered, sold: 0 })),
});

describe("lane", () => {
  const frames = [frame("d0", [[1, 100], [2, 200]]), frame("d1", [[1, 110], [2, 200], [3, 150]]), frame("d2", [[1, 120]])];

  it("glides a price between two days", () => {
    const d = interpolate(frames, 0.5).find((x) => x.id === 1)!;
    expect(d.price).toBeCloseTo(105);
    expect(d.alpha).toBe(1);
  });

  it("fades sellers that appear or disappear", () => {
    const mid = interpolate(frames, 0.5);
    expect(mid.find((x) => x.id === 3)!.alpha).toBeCloseTo(0.5);
    const late = interpolate(frames, 1.75);
    expect(late.find((x) => x.id === 2)!.alpha).toBeCloseTo(0.25);
  });

  it("keeps the last whole days as a trail", () => {
    const d = interpolate(frames, 2).find((x) => x.id === 1)!;
    expect(d.trail).toEqual([100, 110]);
  });

  it("finds 3+ sellers within 0.5% and ignores pairs", () => {
    const g = sameFrame([
      { id: 1, price: 1000 },
      { id: 2, price: 1003 },
      { id: 3, price: 1005 },
      { id: 4, price: 1100 },
      { id: 5, price: 1101 },
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].ids).toEqual([1, 2, 3]);
    expect(sameFrame([{ id: 1, price: 1 }, { id: 2, price: 1 }])).toEqual([]);
  });

  it("orders rows by median price and pads the axis", () => {
    expect(rowOrder(frames)).toEqual([1, 3, 2]);
    const [lo, hi] = priceRange(frames)!;
    expect(lo).toBeLessThan(100);
    expect(hi).toBeGreaterThan(200);
  });
});
