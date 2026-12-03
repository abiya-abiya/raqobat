/* One seller across the radar: its price against each market's index (one small chart per market,
   since markets differ in unit), and a desk of the articles its signals cite and its affiliates. */
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { FolderSearch } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { EMPHASIS, SERIES } from "../components/charts/palette";
import { compact, full } from "../components/charts/scale";
import { TimeChart } from "../components/charts/TimeChart";
import { Desk } from "../components/desk/Desk";
import { RADAR_LEGEND, sellerGraph } from "../components/desk/radarGraphs";
import { RadarHeader } from "../components/radar/RadarHeader";
import { signalBands } from "../components/radar/MarketCharts";
import { useStartCase } from "../components/tergov/useStartCase";
import { Button, ErrorNote, Spinner } from "../components/ui";
import { api } from "../lib/api";
import type { Decision, RadarSignal } from "../lib/types";

const DECIDED: Record<Decision, string> = { confirmed: "Signal tasdiqlandi", rejected: "Signal rad etildi", pending: "Qaror bekor qilindi" };

export function SellerPage() {
  const startCase = useStartCase();
  const { id: raw = "" } = useParams();
  const id = Number(raw);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const seller = useQuery({ queryKey: ["radar", "seller", id], queryFn: () => api.radar.seller(id), enabled: Number.isFinite(id) });
  const markets = seller.data?.markets ?? [];
  const details = useQueries({ queries: markets.map((m) => ({ queryKey: ["radar", "market", m.code], queryFn: () => api.radar.market(m.code) })) });
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const desk = useMemo(() => (seller.data ? sellerGraph(seller.data) : null), [seller.data]);
  const signals = useMemo(() => markets.flatMap((m) => m.signals), [markets]);
  const signalOf = (nodeId: string) => signals.find((s) => `signal-${s.id}` === nodeId);

  const run = async (nodeId: string, job: () => Promise<RadarSignal>, ok: string) => {
    setBusy((b) => new Set(b).add(nodeId));
    try {
      const updated = await job();
      await qc.invalidateQueries({ queryKey: ["radar", "seller", id] });
      qc.invalidateQueries({ queryKey: ["radar", "market", updated.market] });
      qc.invalidateQueries({ queryKey: ["radar", "overview"] });
      qc.invalidateQueries({ queryKey: ["radar", "stats"] });
      qc.invalidateQueries({ queryKey: ["entity"] }); // board cards show the decision and the open signal count
      toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Saqlanmadi");
    } finally {
      setBusy((b) => {
        const n = new Set(b);
        n.delete(nodeId);
        return n;
      });
    }
  };

  const s = seller.data?.seller;
  const lead = seller.data
    ? `${markets.length} bozorda savdo qiladi, ${signals.length} ta signalda qatnaşgan. ${
        seller.data.affiliates.length ? `${seller.data.affiliates.length} ta aloqador sotuvçi: umumiy rahbar, taʼsisçi yoki manzil.` : "Reyestrda aloqador sotuvçi topilmadi."
      }${s?.synthetic ? " Sintetik sotuvçi: namuna dunyodan." : ""}`
    : undefined;

  return (
    <>
      <RadarHeader
        back={{ to: "/radar", label: "Bozor radari" }}
        title={s?.name ?? "Sotuvçi"}
        lead={lead}
        actions={
          s && (
            <Button variant="primary" size="sm" loading={startCase.pending} icon={<FolderSearch className="size-4" aria-hidden />} onClick={() => startCase.start("seller", String(s.id))}>
              Tergov boşlaş
            </Button>
          )
        }
      />
      <ErrorNote error={seller.error} />
      {seller.isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner className="size-6" />
        </div>
      )}

      {markets.length > 0 && (
        <div className={clsx("mb-6 grid gap-6", markets.length > 1 && "lg:grid-cols-2")}>
          {markets.map((m, i) => {
            const d = details[i]?.data;
            const own = d?.price[String(id)];
            return (
              <section key={m.code} className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-5">
                {!d ? (
                  <div className="grid h-[220px] place-items-center">
                    <Spinner className="size-5" />
                  </div>
                ) : (
                  <TimeChart
                    title={m.title}
                    subtitle={`Sotuvçi narxi va bozor indeksi, söm / ${d.market.unit || "birlik"}. ${m.signals.length ? `${m.signals.length} ta signal oynasi körsatilgan.` : "Signal yöq."}`}
                    days={d.days}
                    series={[
                      { id: "own", label: s?.name ?? "Sotuvçi", values: own ?? d.days.map(() => null), kind: "line", color: SERIES[0] },
                      { id: "index", label: "Bozor indeksi", values: d.index, kind: "line", color: EMPHASIS, emphasis: true },
                    ]}
                    bands={signalBands(m.signals, null, (sid) => navigate(`/radar/bozor/${encodeURIComponent(m.code)}?signal=${sid}`))}
                    yFormat={compact}
                    valueFormat={(v) => `${full(v)} söm`}
                    height={220}
                  />
                )}
                <Link to={`/radar/bozor/${encodeURIComponent(m.code)}`} className="mt-3 inline-block text-[13.5px] font-medium text-cobalt hover:underline">
                  Bozorni oçiş →
                </Link>
              </section>
            );
          })}
        </div>
      )}

      {desk && (signals.length > 0 || (seller.data?.affiliates.length ?? 0) > 0) && (
        <Desk
          simple
          tone="gold"
          storageKey={`ziyrak.desk.seller.${id}`}
          rootId="seller"
          nodes={desk.nodes}
          edges={desk.edges}
          ringLabels={["Moddalar va aloqadorlar", "Signallar"]}
          radii={[330, 660, 1000]}
          legend={RADAR_LEGEND}
          title={s?.name}
          className="h-[calc(100dvh-150px)] min-h-[560px]"
          busy={busy}
          decisionOf={(nid) => signalOf(nid)?.decision ?? null}
          onDecide={(nid, decision) => {
            const sig = signalOf(nid);
            if (sig) run(nid, () => api.radar.review(sig.id, decision, sig.note), DECIDED[decision]);
          }}
          onCutEdge={(edge) => {
            const m = desk.meta.get(edge.id);
            const sig = m && signals.find((x) => x.id === m.signalId);
            if (!m || !sig) return;
            run(`signal-${sig.id}`, () => api.radar.setLawRefs(sig.id, sig.law_refs.filter((r) => r !== m.code)), "Ip uzildi: modda signaldan olib taşlandi");
          }}
          onOpenNode={(nid) => {
            if (nid.startsWith("seller-")) navigate(`/radar/sotuvchi/${nid.slice(7)}`);
            const sig = signalOf(nid);
            if (sig) navigate(`/radar/bozor/${encodeURIComponent(sig.market)}?signal=${sig.id}`);
          }}
        />
      )}
    </>
  );
}
