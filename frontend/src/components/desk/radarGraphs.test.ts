import { describe, expect, it } from "vitest";
import type { RadarMarketDetail, RadarSellerDetail, RadarSignal } from "../../lib/types";
import { isWeakEdge, marketGraph, sellerGraph } from "./radarGraphs";
import { radialFrom } from "./tree";
import type { TreeNode } from "./tree";

function signal(id: number, refs: string[], sellers: number[], extra: Partial<RadarSignal> = {}): RadarSignal {
  return {
    id,
    market: "lpg",
    kind: "parallel_price",
    kind_label: "Parallel narx",
    start: "2026-10-01",
    end: "2026-10-14",
    score: 0.8,
    severity: "high",
    sellers: sellers.map((s) => ({ id: s, name: `Namuna ${s}`, synthetic: true })),
    evidence: {},
    law_refs: refs,
    laws: refs.map((r) => ({ id: r, label: r, law: "competition", law_title: "Raqobat töğrisida", article: r.split(":")[1], title: "Modda", source: "", excerpt: "" })),
    explanation: "Izoh.",
    decision: "pending",
    note: "",
    reviewed_at: null,
    synthetic: true,
    ...extra,
  };
}

function detail(signals: RadarSignal[]): RadarMarketDetail {
  return {
    market: { code: "lpg", title: "Suyultirilgan gaz", group: "fuel", unit: "tonna", auto: false, synthetic_share: 1, last_price: 1, change_7d: 0, change_30d: 0, spark: [], risk: 0.9, signals_open: signals.length, retail: false, regulated: false, regulated_note: "" },
    period_days: 120,
    days: [],
    sellers: [1, 2, 3].map((id) => ({ id, name: `Namuna ${id}`, synthetic: true, simulated: false, share: 0.3, change_30d: 0.1, group: id < 3 ? "g1" : null })),
    price: {},
    offered: {},
    sold: [],
    deal_price: [],
    index: [],
    retail: {},
    usd: [],
    factor_ok: true,
    signals,
  };
}

function depths(root: TreeNode): Map<number, string[]> {
  const out = new Map<number, string[]>();
  const walk = (n: TreeNode, d: number) => {
    out.set(d, [...(out.get(d) ?? []), n.id]);
    n.children?.forEach((c) => walk(c, d + 1));
  };
  walk(root, 0);
  return out;
}

describe("marketGraph", () => {
  it("puts laws on ring 1 and sellers under signals", () => {
    const g = marketGraph(detail([signal(1, ["competition:19", "competition:29"], [1, 2]), signal(2, ["competition:11"], [2, 3])]), [{ a: 1, b: 2, kind: "director", detail: "" }]);
    const byId = new Map(g.edges.map((e) => [e.id, e]));
    const tree = radialFrom("market", g.edges, (id) => isWeakEdge(byId.get(id)!));
    const d = depths(tree);
    expect(d.get(1)!.sort()).toEqual(["law-competition:11", "law-competition:19", "law-competition:29"]);
    expect(d.get(2)!.sort()).toEqual(["signal-1", "signal-2"]);
    expect(d.get(3)!.sort()).toEqual(["seller-1", "seller-2", "seller-3"]);
  });

  it("affiliation strings are weak", () => {
    const g = marketGraph(detail([signal(1, ["competition:19"], [1, 2])]), [{ a: 1, b: 2, kind: "director", detail: "" }]);
    const aff = g.edges.find((e) => e.id === "aff-1-2")!;
    expect(isWeakEdge(aff)).toBe(true);
    expect(aff.data?.label).toBe("umumiy rahbar");
    expect(g.edges.some((e) => e.id === "aff-1-3")).toBe(false);
  });

  it('signal without law_refs hangs on "law-none"', () => {
    const g = marketGraph(detail([signal(5, [], [1])]), []);
    const e = g.edges.find((x) => x.target === "signal-5")!;
    expect(e.source).toBe("law-none");
    expect(e.data?.cuttable).toBe(false);
    expect(g.meta.get(e.id)).toEqual({ signalId: 5, code: "none" });
  });

  it("cite edges carry tone from decision", () => {
    const g = marketGraph(detail([signal(1, ["competition:19"], [1], { decision: "confirmed" }), signal(2, ["competition:19"], [1], { severity: "low" })]), []);
    expect(g.edges.find((e) => e.id === "cite-1-competition:19")!.data?.tone).toBe("confirmed");
    expect(g.edges.find((e) => e.id === "cite-2-competition:19")!.data?.tone).toBe("low");
    expect(g.nodes.find((n) => n.id === "law-competition:19")!.data).toMatchObject({ count: 2, countLabel: "signal" });
  });
});

describe("sellerGraph", () => {
  it("roots at the seller with its signals' articles and its affiliates", () => {
    const d: RadarSellerDetail = {
      seller: { id: 1, name: "Namuna 1", tin: null, region: "", synthetic: true, simulated: false },
      markets: [{ code: "lpg", title: "Gaz", signals: [signal(1, ["competition:19"], [1, 2])] }],
      affiliates: [{ id: 2, name: "Namuna 2", kind: "founder", detail: "" }],
    };
    const g = sellerGraph(d);
    expect(g.nodes[0].id).toBe("seller");
    expect(g.edges.find((e) => e.source === "seller" && e.target === "law-competition:19")).toBeTruthy();
    expect(g.edges.find((e) => e.target === "seller-2")!.data?.label).toBe("umumiy taʼsisçi");
  });
});
