import { describe, expect, it } from "vitest";
import type { Finding, LegalSource } from "../../lib/types";
import { MAX_OPEN_CLAUSES, analysisGraph, companyGraph } from "./graphs";

let nextId = 1;
function finding(refs: string[], extra: Partial<Finding> = {}): Finding {
  const id = nextId++;
  return {
    id,
    version_id: 1,
    clause_id: `c${id}`,
    clause: { id: `c${id}`, number: `${id}.1`, text: "Band matni", position: id } as Finding["clause"],
    unfair: true,
    category: "A_unilateral_change",
    category_label: "Bir tomonlama özgartiriş",
    law_refs: refs,
    laws: [],
    severity: "high",
    rationale: "",
    quote: "Band matni",
    model: "fake",
    decision: "pending",
    note: "",
    reviewed_at: null,
    ...extra,
  };
}

function source(code: string, id: number): LegalSource {
  return { id, code, title: `${code} qonuni`, act: "", kind: "builtin", url: null, n_articles: 3, n_collections: 1, created_at: "" };
}

describe("analysisGraph", () => {
  const sources = [source("competition", 1), source("consumer", 2), source("ecommerce", 3)];

  it("roots at the document and hangs every collection law from it, clean ones included", () => {
    const g = analysisGraph({ company: "Namuna", title: "Oferta" }, [finding(["competition:18"])], sources);
    expect(g.nodes[0].id).toBe("doc");
    const own = g.edges.filter((e) => e.source === "doc").map((e) => e.target).sort();
    expect(own).toEqual(["law-competition", "law-consumer", "law-ecommerce"]);
    expect(g.nodes.find((n) => n.id === "law-consumer")!.data).toMatchObject({ clean: true, count: 0 });
  });

  it("puts a clause under its first cited law and links further laws with a dashed string", () => {
    const f = finding(["ecommerce:13", "competition:18"]);
    const g = analysisGraph({ company: "Namuna", title: "Oferta" }, [f], sources);
    const cites = g.edges.filter((e) => e.target === `clause-${f.id}`);
    expect(cites.map((e) => [e.source, !!e.data?.dashed])).toEqual([
      ["law-ecommerce", false],
      ["law-competition", true],
    ]);
    expect(g.meta.get(cites[1].id)).toEqual({ findingId: f.id, code: "competition" });
  });

  it("collects findings without articles under one node that cannot be cut", () => {
    const f = finding([]);
    const g = analysisGraph({ company: "Namuna", title: "Oferta" }, [f], sources);
    const e = g.edges.find((x) => x.target === `clause-${f.id}`)!;
    expect(e.source).toBe("law-none");
    expect(e.data?.cuttable).toBe(false);
  });

  it("ignores fair clauses", () => {
    const g = analysisGraph({ company: "Namuna", title: "Oferta" }, [finding(["competition:18"], { unfair: false })], sources);
    expect(g.nodes.some((n) => n.type === "clause")).toBe(false);
  });
});

describe("companyGraph", () => {
  it("keeps every law open while the board fits", () => {
    const doc = { id: 1, title: "Oferta", profile_title: "Marketpleys", findings: [...Array(MAX_OPEN_CLAUSES - 4)].map(() => finding(["competition:18"])) };
    expect(companyGraph("Namuna", [doc]).busyLaws).toEqual([]);
  });

  it("folds the busiest laws first once the board is too crowded", () => {
    const busy = [...Array(MAX_OPEN_CLAUSES)].map(() => finding(["competition:18"]));
    const few = [...Array(5)].map(() => finding(["consumer:9"]));
    const doc = { id: 7, title: "Oferta", profile_title: "Marketpleys", findings: [...busy, ...few] };
    expect(companyGraph("Namuna", [doc]).busyLaws).toEqual(["law-7-competition"]);
  });
});

describe("law counts", () => {
  it("counts every clause that cites a law, even as its second law", () => {
    const f = finding(["ecommerce:13", "competition:18"]);
    const g = analysisGraph({ company: "Namuna", title: "Oferta" }, [f], [source("competition", 1), source("ecommerce", 3)]);
    expect(g.nodes.find((n) => n.id === "law-competition")!.data).toMatchObject({ clean: false, count: 1 });
  });

  it("draws a second citation as a faint string", () => {
    const f = finding(["ecommerce:13", "competition:18"]);
    const g = analysisGraph({ company: "Namuna", title: "Oferta" }, [f], [source("competition", 1), source("ecommerce", 3)]);
    const faint = g.edges.filter((e) => e.target === `clause-${f.id}`).map((e) => !!e.data?.faint);
    expect(faint).toEqual([false, true]);
  });
});
