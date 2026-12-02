import { describe, expect, it } from "vitest";
import { wordDiff } from "./worddiff";

describe("wordDiff", () => {
  it("keeps Cyrillic words whole", () => {
    const parts = wordDiff("между Пользователем и Продавцом", "между Пользователю и Продавцом");
    expect(parts).toEqual([
      { value: "между ", added: false, removed: false },
      { value: "Пользователем", added: false, removed: true },
      { value: "Пользователю", added: true, removed: false },
      { value: " и Продавцом", added: false, removed: false },
    ]);
  });

  it("marks a changed number in Uzbek Latin text", () => {
    const parts = wordDiff("komissiya 10 foizni", "komissiya 15 foizni");
    expect(parts.filter((p) => p.removed).map((p) => p.value)).toEqual(["10"]);
    expect(parts.filter((p) => p.added).map((p) => p.value)).toEqual(["15"]);
  });

  it("returns one unchanged part for equal text", () => {
    expect(wordDiff("bir xil", "bir xil")).toEqual([{ value: "bir xil", added: false, removed: false }]);
  });
});
