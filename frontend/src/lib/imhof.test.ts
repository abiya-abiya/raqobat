import { describe, expect, it } from "vitest";
import { alarmRanges, bandPath, dayReadout, fmtProb, fmtScreen, lastReadable, linePath, outsideBand, sparkDomain } from "./imhof";
import type { RadarImhof } from "./types";

const x = (i: number) => i * 10;
const y = (v: number) => 100 - v;

describe("imhof helpers", () => {
  it("formats each screen in its own way and shows a gap as a dash", () => {
    expect(fmtScreen("cv", 0.0512)).toBe("0,051");
    expect(fmtScreen("spread", 0.125)).toBe("12,5%");
    expect(fmtScreen("kurtosis", 1.64)).toBe("1,64");
    expect(fmtScreen("skewness", -0.4)).toBe("−0,40");
    expect(fmtScreen("rel_distance", null)).toBe("—");
    expect(fmtProb(0.874)).toBe("87%");
    expect(fmtProb(null)).toBe("—");
  });

  it("outsideBand is false when the band or the value is missing", () => {
    expect(outsideBand(1, 2, 3)).toBe(true);
    expect(outsideBand(4, 2, 3)).toBe(true);
    expect(outsideBand(2.5, 2, 3)).toBe(false);
    expect(outsideBand(null, 2, 3)).toBe(false);
    expect(outsideBand(5, null, null)).toBe(false);
  });

  it("linePath leaves a gap at a null and draws nothing for no data", () => {
    expect(linePath([1, 2, null, 3, 4], x, y)).toBe("M0.0,99.0L10.0,98.0M30.0,97.0L40.0,96.0");
    expect(linePath([null, null], x, y)).toBe("");
  });

  it("bandPath is a closed shape over the days where both edges exist", () => {
    expect(bandPath([1, 1, null], [3, 3, 3], x, y)).toBe("M0.0,97.0L10.0,97.0L10.0,99.0L0.0,99.0Z");
    expect(bandPath([null], [null], x, y)).toBe("");
  });

  it("alarmRanges maps dates to day indexes and drops runs outside the shown days", () => {
    const days = ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08"];
    expect(alarmRanges(days, [{ start: "2026-01-06", end: "2026-01-07" }])).toEqual([[1, 2]]);
    expect(alarmRanges(days, [{ start: "2025-12-01", end: "2026-01-05" }])).toEqual([[0, 0]]);
    expect(alarmRanges(days, [{ start: "2025-12-01", end: "2025-12-20" }])).toEqual([]);
  });

  it("sparkDomain pads and never returns a flat range", () => {
    const [a, b] = sparkDomain([1, 1, null], [1, 1, 1], [1, 1, 1]);
    expect(b).toBeGreaterThan(a);
    expect(sparkDomain([null], [null], [null])).toEqual([0, 1]);
  });

  it("dayReadout joins the screens, the probability and the largest push", () => {
    const col = (v: number | null) => ({ label: "L", value: [v], recent: [v], base_lo: [1], base_hi: [2] });
    const res: RadarImhof = {
      market: "m",
      synthetic: true,
      days: ["2026-01-05"],
      sellers: [5],
      screens: { cv: col(0.5), spread: col(1.5), kurtosis: col(null), skewness: col(0), rel_distance: col(0) },
      probability: [0.93],
      drivers: [[{ feature: "spread_change", label: "Narx tarqoqligi: bazaga nisbatan özgariş", push: 1.2, value: -2 }]],
      threshold: 0.9,
      streak_days: 5,
      alarms: [],
      model: { trained_on: "", synthetic: true },
    };
    const r = dayReadout(res, 0);
    expect(r.probability).toBe("93%");
    expect(r.above).toBe(true);
    expect(r.drivers).toBe("Narx tarqoqligi");
    expect(r.rows.find((row) => row.key === "cv")?.outside).toBe(true);
    expect(r.rows.find((row) => row.key === "spread")?.outside).toBe(false);
    expect(r.rows.find((row) => row.key === "kurtosis")?.value).toBe("—");
  });

  it("lastReadable skips the trailing days with no sellers (deals only), so the headline is not empty", () => {
    expect(lastReadable([4, 4, 3, 0, 0])).toBe(2);
    expect(lastReadable([4, 4, 4])).toBe(2);
    expect(lastReadable([0, 0])).toBe(1); // nothing to read: the last day, as before
    expect(lastReadable([])).toBeNull();
  });
});
