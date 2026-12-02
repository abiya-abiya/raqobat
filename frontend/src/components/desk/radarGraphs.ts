/* Builders that turn radar API data into desk graphs: market → law articles → signals → sellers. */
import type { Edge, Node } from "@xyflow/react";
import type { AffiliationKind, RadarAffiliation, RadarMarketDetail, RadarSellerDetail, RadarSignal } from "../../lib/types";
import type { DeskEdgeData, DeskTone } from "./edges";
import type { DeskGraph } from "./graphs";
import type { LegendRow } from "./Desk";

export interface SignalCiteMeta {
  signalId: number;
  /** the cited article, "competition:19"; "none" for a signal that cites nothing */
  code: string;
}

export const AFFILIATION_LABEL: Record<AffiliationKind, string> = {
  director: "umumiy rahbar",
  founder: "umumiy taʼsisçi",
  address: "umumiy manzil",
};

export const RADAR_LEGEND: LegendRow[] = [
  ["#22c55e", "Tasdiqlangan signal", false],
  ["#ef4444", "Rad etilgan signal", false],
  ["#ff6b5e", "Kutilmoqda: yuqori xavf", false],
  ["#f5a623", "Kutilmoqda: örta xavf", false],
  ["#7da2f0", "Kutilmoqda: past xavf", false],
  ["rgba(255,255,255,0.55)", "Signal keltirgan ikkinçi modda", true],
  ["#ffd86b", "Aloqadorlik (10-modda) yoki qöl bilan ulangan ip", true],
];

export const signalNodeId = (id: number) => `signal-${id}`;
export const sellerNodeId = (id: number) => `seller-${id}`;
export const lawNodeId = (ref: string) => `law-${ref}`;

/** An edge the tree must not follow first: a second article, a seller's second signal, an affiliation. */
export const isWeakEdge = (e: Edge<DeskEdgeData>) => !!e.data && (!!e.data.faint || e.data.tone === "note");

export function signalTone(s: Pick<RadarSignal, "decision" | "severity">): DeskTone {
  if (s.decision === "confirmed") return "confirmed";
  if (s.decision === "rejected") return "rejected";
  return s.severity ?? "medium";
}

const dm = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${d}.${m}`;
};

export const signalPeriod = (s: Pick<RadarSignal, "start" | "end">) => `${dm(s.start)}–${dm(s.end)}`;

const pct = (v: number) => `${Math.round(v * 100)}%`;

function signalNode(s: RadarSignal): Node {
  return {
    id: signalNodeId(s.id),
    type: "clause",
    position: { x: 0, y: 0 },
    data: {
      number: null,
      kicker: signalPeriod(s),
      category: s.kind_label,
      excerpt: s.explanation || s.kind_label,
      severity: s.severity,
      decision: s.decision,
      plain: true,
    },
  };
}

function articleTitle(s: RadarSignal, ref: string): { title: string; act: string } {
  const law = s.laws.find((l) => l.id === ref);
  const number = ref.split(":")[1] ?? ref;
  return { title: `${number}-modda${law?.title ? `: ${law.title}` : ""}`, act: law?.law_title ?? ref.split(":")[0] };
}

/** Signals under the articles they cite (first article solid, later ones faint and dashed). */
function citeSignals(rootId: string, signals: RadarSignal[], nodes: Node[], edges: Edge<DeskEdgeData>[], meta: Map<string, SignalCiteMeta>) {
  const laws = new Map<string, { title: string; act: string; count: number }>();
  for (const s of signals) {
    nodes.push(signalNode(s));
    const refs = s.law_refs.length ? [...new Set(s.law_refs)] : ["none"];
    refs.forEach((ref, i) => {
      if (!laws.has(ref)) laws.set(ref, ref === "none" ? { title: "Moddasiz signallar", act: "", count: 0 } : { ...articleTitle(s, ref), count: 0 });
      laws.get(ref)!.count += 1;
      const eid = `cite-${s.id}-${ref}`;
      meta.set(eid, { signalId: s.id, code: ref });
      edges.push({
        id: eid,
        source: lawNodeId(ref),
        target: signalNodeId(s.id),
        type: "desk",
        data: { tone: signalTone(s), cuttable: ref !== "none", dashed: i > 0 || s.decision === "rejected", faint: i > 0 },
      });
    });
  }
  for (const [ref, info] of laws) {
    nodes.push({
      id: lawNodeId(ref),
      type: "law",
      position: { x: 0, y: 0 },
      data: { title: info.title, articles: info.act, count: info.count, countLabel: "signal", clean: info.count === 0 },
    });
    edges.push({ id: `own-${lawNodeId(ref)}`, source: rootId, target: lawNodeId(ref), type: "desk", data: { tone: "support" } });
  }
}

/** Market board: the market, the articles its signals cite, the signals, and the sellers in each signal. */
export function marketGraph(
  detail: RadarMarketDetail,
  affiliations: RadarAffiliation[],
): DeskGraph & { meta: Map<string, SignalCiteMeta> } {
  const nodes: Node[] = [];
  const edges: Edge<DeskEdgeData>[] = [];
  const meta = new Map<string, SignalCiteMeta>();
  const { market, signals } = detail;
  const open = signals.filter((s) => s.decision === "pending").length;
  nodes.push({
    id: "market",
    type: "company",
    position: { x: 0, y: 0 },
    data: {
      name: market.title,
      documents: 0,
      unfair: signals.length,
      kicker: "Bozor",
      icon: "store",
      chips: [
        { label: `${detail.sellers.length} sotuvçi`, tone: "plain" },
        { label: `${signals.length} signal`, tone: open ? "red" : "plain" },
      ],
    },
  });
  citeSignals("market", signals, nodes, edges, meta);

  const sellers = new Map(detail.sellers.map((s) => [s.id, s]));
  const placed = new Set<number>();
  for (const s of signals) {
    for (const who of s.sellers) {
      const first = !placed.has(who.id);
      if (first) {
        placed.add(who.id);
        const row = sellers.get(who.id);
        const count = signals.filter((x) => x.sellers.some((y) => y.id === who.id)).length;
        nodes.push({
          id: sellerNodeId(who.id),
          type: "doc",
          position: { x: 0, y: 0 },
          data: {
            company: who.name,
            title: row?.group ? "Şaxslar guruhida (10-modda)" : who.synthetic ? "Sintetik sotuvçi" : "Sotuvçi",
            kicker: "Sotuvçi",
            unfair: count,
            confirmed: 0,
            rejected: 0,
            chips: [
              { label: `${count} signal`, tone: "red" },
              ...(row ? [{ label: `${pct(row.share)} hajm`, tone: "plain" as const }] : []),
            ],
          },
        });
      }
      edges.push({
        id: `own-${signalNodeId(s.id)}-${sellerNodeId(who.id)}`,
        source: signalNodeId(s.id),
        target: sellerNodeId(who.id),
        type: "desk",
        data: { tone: "support", faint: !first, dashed: !first },
      });
    }
  }
  for (const a of affiliations) {
    if (!placed.has(a.a) || !placed.has(a.b)) continue;
    edges.push({
      id: `aff-${a.a}-${a.b}`,
      source: sellerNodeId(a.a),
      target: sellerNodeId(a.b),
      type: "desk",
      data: { tone: "note", dashed: true, faint: true, label: AFFILIATION_LABEL[a.kind] ?? a.kind },
    });
  }
  return { nodes, edges, meta };
}

/** Seller board: the seller, the articles of the signals it is in (across markets), and its affiliates. */
export function sellerGraph(detail: RadarSellerDetail): DeskGraph & { meta: Map<string, SignalCiteMeta> } {
  const nodes: Node[] = [];
  const edges: Edge<DeskEdgeData>[] = [];
  const meta = new Map<string, SignalCiteMeta>();
  const signals = detail.markets.flatMap((m) => m.signals);
  nodes.push({
    id: "seller",
    type: "company",
    position: { x: 0, y: 0 },
    data: {
      name: detail.seller.name,
      documents: detail.markets.length,
      unfair: signals.length,
      kicker: detail.seller.synthetic ? "Sotuvçi (sintetik)" : "Sotuvçi",
      icon: "user",
      chips: [
        { label: `${detail.markets.length} bozor`, tone: "plain" },
        { label: `${signals.length} signal`, tone: signals.length ? "red" : "plain" },
      ],
    },
  });
  citeSignals("seller", signals, nodes, edges, meta);
  for (const a of detail.affiliates) {
    const id = sellerNodeId(a.id);
    if (!nodes.some((n) => n.id === id)) {
      nodes.push({
        id,
        type: "doc",
        position: { x: 0, y: 0 },
        data: { company: a.name, title: AFFILIATION_LABEL[a.kind] ?? a.kind, kicker: "Aloqador sotuvçi", unfair: 0, confirmed: 0, rejected: 0, chips: [{ label: "10-modda", tone: "plain" }] },
      });
    }
    edges.push({
      id: `aff-seller-${a.id}-${a.kind}`,
      source: "seller",
      target: id,
      type: "desk",
      data: { tone: "note", dashed: true, label: AFFILIATION_LABEL[a.kind] ?? a.kind },
    });
  }
  return { nodes, edges, meta };
}
