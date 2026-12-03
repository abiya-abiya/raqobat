import { describe, expect, it } from "vitest";
import { formatRange, formatSom, sumAt, tween, tweenMs } from "./harm";

describe("formatSom", () => {
  it("writes big amounts the Uzbek way", () => {
    expect(formatSom(28_900_000_000)).toBe("28,9 mlrd söm");
    expect(formatSom(2_300_000_000)).toBe("2,3 mlrd söm");
    expect(formatSom(850_000_000)).toBe("850 mln söm");
    expect(formatSom(12_400_000)).toBe("12 mln söm");
    expect(formatSom(3_140_000)).toBe("3,1 mln söm");
    expect(formatSom(40_000)).toBe("40 ming söm");
    expect(formatSom(300)).toBe("300 söm");
    expect(formatSom(0)).toBe("0 söm");
  });
  it("drops a trailing zero decimal", () => {
    expect(formatSom(2_000_000_000)).toBe("2 mlrd söm");
  });
  it("formats a range", () => {
    expect(formatRange(1_900_000_000, 2_800_000_000)).toBe("1,9 mlrd söm – 2,8 mlrd söm");
  });
});

describe("tween", () => {
  it("starts at from, ends at to, and is monotone", () => {
    expect(tween(10, 110, 0)).toBe(10);
    expect(tween(10, 110, 1)).toBe(110);
    expect(tween(10, 110, 2)).toBe(110);
    expect(tween(10, 110, 0.5)).toBeGreaterThan(60);
    expect(tween(10, 110, 0.3)).toBeLessThan(tween(10, 110, 0.6));
  });
  it("takes longer for bigger relative jumps", () => {
    expect(tweenMs(0, 0)).toBe(250);
    expect(tweenMs(0, 100)).toBe(900);
    expect(tweenMs(95, 100)).toBeLessThan(tweenMs(50, 100));
  });
});

describe("sumAt", () => {
  it("adds the day across markets", () => {
    expect(sumAt([[1, 2, 3], [10, 20, 30], undefined, [5]], 1)).toBe(22);
    expect(sumAt([], 0)).toBe(0);
  });
});
