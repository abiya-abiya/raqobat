import { describe, expect, it } from "vitest";
import { accuracyText, caseStartFor, cartelRef } from "./alert";

describe("alert helpers", () => {
  it("builds the cartel ref like the backend", () => {
    expect(cartelRef("lpg", [3, 1, 2, 2])).toBe("lpg~1.2.3");
  });

  it("opens the right case", () => {
    expect(caseStartFor({ kind: "moved_together", sellers: [3, 1, 2] }, "lpg")).toEqual({ kind: "cartel", ref: "lpg~1.2.3", with: ["members", "market"] });
    expect(caseStartFor({ kind: "cluster", sellers: [1, 2] }, "lpg")).toEqual({ kind: "market", ref: "lpg" });
    expect(caseStartFor({ kind: "leader_jump", sellers: [9] }, "lpg")).toEqual({ kind: "seller", ref: "9" });
    expect(caseStartFor({ kind: "withhold_rise", sellers: [] }, "lpg")).toEqual({ kind: "market", ref: "lpg" });
  });

  it("words the accuracy", () => {
    expect(accuracyText({ accuracy: 0.84 })).toBe("Sinovdagi aniqlik: 84%");
    expect(accuracyText({ accuracy: null })).toContain("kam maʼlumot");
  });
});
