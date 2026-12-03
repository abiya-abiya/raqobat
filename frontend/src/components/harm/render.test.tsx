import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Harm } from "../../lib/types";
import { HarmBlock, HarmInline } from "./HarmBlock";
import { HarmCounter } from "./HarmCounter";

const ok: Harm = {
  status: "ok",
  method: "before_after_fx",
  method_label: "Oldin va keyin (kursga tuzatilgan)",
  low: 1_900_000_000,
  central: 2_300_000_000,
  high: 2_800_000_000,
  overcharge_pct: 0.213,
  overcharge_unit: 1_500_000,
  volume: 1500,
  unit: "tonna",
  scope: "market",
  share: 1,
  days: 12,
  baseline_days: 20,
  reason: "",
  assumptions: ["Kartelsiz narx: taqqoslaş davri."],
};

describe("harm views", () => {
  it("labels the figure as an estimate", () => {
    const html = renderToStaticMarkup(<HarmBlock harm={ok} />);
    expect(html).toContain("2,3 mlrd söm");
    expect(html).toContain("taxmin, isbot emas");
    expect(html).toContain("21,3%");
  });
  it("says why there is no figure", () => {
    const html = renderToStaticMarkup(<HarmBlock harm={{ ...ok, status: "none", reason: "narx yuqori emas" }} />);
    expect(html).toContain("Hisoblanmadi: narx yuqori emas");
    expect(renderToStaticMarkup(<HarmInline harm={{ ...ok, status: "none" }} />)).toBe("");
    expect(renderToStaticMarkup(<HarmBlock harm={null} />)).toBe("");
  });
  it("draws the counter with its estimate label and an accessible value", () => {
    const html = renderToStaticMarkup(<HarmCounter value={850_000_000} low={700_000_000} high={1_000_000_000} method="Usul" assumptions={["a"]} />);
    expect(html).toContain("850 mln söm");
    expect(html).toContain("taxmin, isbot emas");
    expect(html).toContain("sr-only");
  });
});
