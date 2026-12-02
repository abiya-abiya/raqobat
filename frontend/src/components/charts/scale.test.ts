import { describe, expect, it } from "vitest";
import { compact, dayLabel, extent, linear, nearest, niceTicks, runs, signedPct } from "./scale";

describe("scale", () => {
  it("niceTicks picks round steps that cover the data", () => {
    expect(niceTicks(0, 97, 5)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(9800, 12600, 4)).toEqual([9000, 10000, 11000, 12000, 13000]);
    expect(niceTicks(0.91, 1.27, 4)).toEqual([0.9, 1, 1.1, 1.2, 1.3]);
    expect(niceTicks(5, 5, 4)).toEqual([4, 4.5, 5, 5.5, 6]);
  });

  it("linear maps ends and inverts", () => {
    const s = linear([0, 100], [300, 0]);
    expect(s(0)).toBe(300);
    expect(s(100)).toBe(0);
    expect(s(50)).toBe(150);
    expect(linear([3, 3], [0, 10])(3)).toBe(5);
  });

  it("runs splits on null runs; nulls are gaps, not zeros", () => {
    expect(runs([1, 2, null, null, 3, null, 4, 5])).toEqual([
      [0, 1],
      [4, 4],
      [6, 7],
    ]);
    expect(runs([null, null])).toEqual([]);
  });

  it("extent skips nulls; nearest snaps to the closest index", () => {
    expect(extent([[null, 4, 2], [7, null]])).toEqual([2, 7]);
    expect(extent([[null]])).toBeNull();
    expect(nearest(37, 0, 100, 5)).toBe(1);
    expect(nearest(-10, 0, 100, 5)).toBe(0);
    expect(nearest(999, 0, 100, 5)).toBe(4);
  });

  it("formats numbers the Uzbek way", () => {
    expect(compact(950)).toBe("950");
    expect(compact(12400)).toBe("12,4 ming");
    expect(compact(3_250_000)).toBe("3,25 mln");
    expect(signedPct(0.1234)).toBe("+12,3%");
    expect(signedPct(-0.05)).toBe("−5,0%");
    expect(dayLabel("2026-10-07")).toBe("07.10");
  });
});
