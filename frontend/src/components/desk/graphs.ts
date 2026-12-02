/* Builders that turn API data into desk graphs. */
import type { Edge, Node } from "@xyflow/react";
import type { Finding, LegalSource } from "../../lib/types";
import type { DeskEdgeData, DeskTone } from "./edges";

export type DeskGraph = { nodes: Node[]; edges: Edge<DeskEdgeData>[] };

export interface CiteMeta {
  findingId: number;
  code: string;
}

function tone(f: Finding): DeskTone {
  if (f.decision === "confirmed") return "confirmed";
  if (f.decision === "rejected") return "rejected";
  return f.severity ?? "medium";
}

function articleLabel(refs: string[], code: string): string {
  const nums = refs.filter((r) => r.startsWith(`${code}:`)).map((r) => r.split(":")[1].replace("-", "¹"));
  return nums.length ? `${nums.join(", ")}-modda` : "";
}

const codeOf = (ref: string) => ref.split(":")[0];

/** count: clauses that break the law at all; primary: clauses whose card hangs under it. */
type LawTally = { title: string; count: number; primary: number };

/** Clause cards under the laws they break; the first cited law is the main string, others are dashed. */
function citeLayer(parentPrefix: string, unfair: Finding[], laws: Map<string, LawTally>, nodes: Node[], edges: Edge<DeskEdgeData>[], meta: Map<string, CiteMeta>) {
  for (const f of unfair) {
    const cid = `clause-${f.id}`;
    nodes.push({
      id: cid,
      type: "clause",
      position: { x: 0, y: 0 },
      data: { number: f.clause.number, excerpt: f.quote, severity: f.severity, category: f.category_label, decision: f.decision },
    });
    const codes = [...new Set(f.law_refs.map(codeOf))];
    if (!codes.length) codes.push("none");
    codes.forEach((code, i) => {
      if (!laws.has(code)) laws.set(code, { title: code === "none" ? "Moddasiz topilmalar" : (f.laws.find((l) => l.law === code)?.law_title ?? code), count: 0, primary: 0 });
      const tally = laws.get(code)!;
      tally.count += 1;
      tally.primary += i === 0 ? 1 : 0;
      const eid = `cite-${parentPrefix}${f.id}-${code}`;
      meta.set(eid, { findingId: f.id, code });
      edges.push({
        id: eid,
        source: `law-${parentPrefix}${code}`,
        target: cid,
        type: "desk",
        data: { tone: tone(f), label: articleLabel(f.law_refs, code), cuttable: code !== "none", dashed: i > 0 || f.decision === "rejected", faint: i > 0 },
      });
    });
  }
}

/** Analysis: document → every source of its collection → clauses that break each source. */
export function analysisGraph(
  doc: { company: string; title: string },
  findings: Finding[],
  sources: LegalSource[],
): DeskGraph & { meta: Map<string, CiteMeta>; sourceIds: Map<string, number> } {
  const unfair = findings.filter((f) => f.unfair);
  const nodes: Node[] = [];
  const edges: Edge<DeskEdgeData>[] = [];
  const meta = new Map<string, CiteMeta>();
  const laws = new Map<string, LawTally>(sources.map((s) => [s.code, { title: s.title, count: 0, primary: 0 }]));
  citeLayer("", unfair, laws, nodes, edges, meta);
  nodes.unshift({
    id: "doc",
    type: "doc",
    position: { x: 0, y: 0 },
    data: {
      company: doc.company,
      title: doc.title,
      unfair: unfair.length,
      confirmed: unfair.filter((f) => f.decision === "confirmed").length,
      rejected: unfair.filter((f) => f.decision === "rejected").length,
    },
  });
  for (const [code, info] of laws) {
    const refs = unfair.flatMap((f) => f.law_refs).filter((r) => codeOf(r) === code);
    nodes.push({
      id: `law-${code}`,
      type: "law",
      position: { x: 0, y: 0 },
      data: { title: info.title, count: info.count, clean: info.count === 0, articles: refs.length ? articleLabel([...new Set(refs)], code) : undefined },
    });
    edges.push({ id: `own-${code}`, source: "doc", target: `law-${code}`, type: "desk", data: { tone: "support" } });
  }
  return { nodes, edges, meta, sourceIds: new Map(sources.map((s) => [s.code, s.id])) };
}

/** Company: company → its documents → laws broken in each → clauses. */
export function companyGraph(
  name: string,
  documents: { id: number; title: string; profile_title: string; findings: Finding[] }[],
): DeskGraph & { meta: Map<string, CiteMeta>; busyLaws: string[] } {
  const nodes: Node[] = [];
  const edges: Edge<DeskEdgeData>[] = [];
  const meta = new Map<string, CiteMeta>();
  const crowded: string[] = [];
  const sizes: [string, number][] = [];
  let total = 0;
  for (const d of documents) {
    const unfair = d.findings.filter((f) => f.unfair);
    total += unfair.length;
    const did = `doc-${d.id}`;
    nodes.push({
      id: did,
      type: "doc",
      position: { x: 0, y: 0 },
      data: {
        company: d.title,
        title: d.profile_title,
        subtitle: "Hujjat",
        unfair: unfair.length,
        confirmed: unfair.filter((f) => f.decision === "confirmed").length,
        rejected: unfair.filter((f) => f.decision === "rejected").length,
      },
    });
    edges.push({ id: `own-${did}`, source: "company", target: did, type: "desk", data: { tone: "support" } });
    const laws = new Map<string, LawTally>();
    citeLayer(`${d.id}-`, unfair, laws, nodes, edges, meta);
    for (const [code, info] of laws) {
      const lid = `law-${d.id}-${code}`;
      nodes.push({
        id: lid,
        type: "law",
        position: { x: 0, y: 0 },
        data: { title: LAW_TITLES[code] ?? info.title, count: info.count, clean: info.count === 0 },
      });
      edges.push({ id: `own-${lid}`, source: did, target: lid, type: "desk", data: { tone: "support" } });
      sizes.push([lid, info.primary]);
    }
  }
  let shown = total;
  for (const [lid, count] of sizes.sort((a, b) => b[1] - a[1])) {
    if (shown <= MAX_OPEN_CLAUSES) break;
    crowded.push(lid);
    shown -= count;
  }
  nodes.unshift({ id: "company", type: "company", position: { x: 0, y: 0 }, data: { name, documents: documents.length, unfair: total } });
  return { nodes, edges, meta, busyLaws: crowded };
}

/** Clause cards shown at once on a company board before the busiest laws start folded. */
export const MAX_OPEN_CLAUSES = 16;

const LAW_TITLES: Record<string, string> = {
  competition: "Raqobat töğrisida",
  consumer: "Isteʼmolçilarning huquqlarini himoya qiliş töğrisida",
  ecommerce: "Elektron tijorat töğrisida",
  advertising: "Reklama töğrisida",
  personal_data: "Şaxsga doir maʼlumotlar töğrisida",
};
