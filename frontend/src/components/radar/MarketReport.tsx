/* The market report: one printable page set (A4 portrait) with the summary, the numbers, the three
   charts, every signal with the inspector's stamp, the sellers and their links, and the cited law. */
import { useQuery } from "@tanstack/react-query";
import { FileDown, Printer } from "lucide-react";
import { api, urls } from "../../lib/api";
import { formatDate, formatDateTime } from "../../lib/format";
import { SEVERITY_LABEL } from "../../lib/labels";
import type { Law, RadarAffiliation, RadarMarketDetail, RadarSignal } from "../../lib/types";
import { AFFILIATION_LABEL } from "../desk/radarGraphs";
import { riskLevel } from "../charts/RiskMeter";
import { LawCitation, Stamp } from "../review";
import { Button, Spinner } from "../ui";
import { HarmBlock, HarmInline } from "../harm/HarmBlock";
import { PriceChart, RetailChart, VolumeChart } from "./MarketCharts";
import { sortSignals } from "./SignalList";
import { TodayPrices } from "./TodayPrices";

function Fact({ label, value, tone }: { label: string; value: string | number; tone?: "carmine" | "turquoise" }) {
  return (
    <div className="px-4 py-3">
      <p className="text-[12px] text-ink-faint">{label}</p>
      <p className={`mt-0.5 text-[22px] font-semibold leading-tight tnum ${tone === "carmine" ? "text-carmine" : tone === "turquoise" ? "text-turquoise" : "text-ink"}`}>{value}</p>
    </div>
  );
}

function H2({ n, children }: { n: number; children: string }) {
  return (
    <h2 className="mb-3 flex items-baseline gap-2.5 text-[17px] font-semibold">
      <span className="text-[13px] font-semibold text-ink-faint tnum">{n}.</span>
      {children}
    </h2>
  );
}

export function MarketReport({ detail, affiliations, period }: { detail: RadarMarketDetail; affiliations: RadarAffiliation[]; period: string }) {
  const code = detail.market.code;
  const summary = useQuery({ queryKey: ["radar", "summary", code, detail.signals.map((s) => `${s.id}${s.decision}`).join()], queryFn: () => api.radar.summary(code), staleTime: 60_000 });
  const signals = sortSignals(detail.signals);
  const confirmed = signals.filter((s) => s.decision === "confirmed").length;
  const pending = signals.filter((s) => s.decision === "pending").length;
  const synthetic = detail.market.synthetic_share > 0;
  const focus: RadarSignal | null = signals.find((s) => s.decision === "confirmed") ?? signals.find((s) => s.decision === "pending") ?? null;

  const involved = new Map<number, { name: string; synthetic: boolean; n: number }>();
  for (const s of signals)
    for (const x of s.sellers) {
      const row = involved.get(x.id) ?? { name: x.name, synthetic: x.synthetic, n: 0 };
      row.n += 1;
      involved.set(x.id, row);
    }
  const shareOf = new Map(detail.sellers.map((s) => [s.id, s.share]));
  const nameOf = new Map(detail.sellers.map((s) => [s.id, s.name]));
  const pairs = affiliations.filter((a) => involved.has(a.a) || involved.has(a.b));
  const laws = new Map<string, Law>();
  for (const s of signals) for (const l of s.laws) laws.set(l.id, l);

  return (
    <article className="print-sheet mx-auto max-w-[920px] rounded-[var(--radius-panel)] border border-rule bg-sheet px-10 py-9 shadow-[0_18px_40px_-34px_rgb(22_33_59/0.45)]">
      <div className="no-print mb-6 flex flex-wrap items-center justify-end gap-2">
        <a
          href={urls.radar.memo(code)}
          className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-4 text-[14.5px] font-medium text-ink hover:bg-porcelain/60"
        >
          <FileDown className="size-4" aria-hidden /> DOCX
        </a>
        <Button variant="primary" icon={<Printer className="size-4" aria-hidden />} onClick={() => window.print()}>
          Çop etiş / PDF
        </Button>
      </div>

      <header className="border-b-2 border-ink pb-5">
        <p className="text-[12.5px] font-semibold text-ink-faint">Raqobatni rivojlantiriş va isteʼmolçilar huquqlarini himoya qiliş qömitasi · Bozor radari</p>
        <h1 className="mt-2 font-serif text-[30px] font-semibold leading-tight">{detail.market.title}: bozor xulosasi</h1>
        <p className="mt-1.5 text-[13.5px] text-ink-soft">
          Davr: {period} · Tuzildi: {formatDateTime(new Date().toISOString())}
        </p>
        {summary.data?.draft !== false && (
          <p className="mt-3 inline-block rounded-[6px] border border-carmine/40 px-2.5 py-1 text-[12px] font-semibold text-carmine">LOYIHA: inspektor hali birorta signalni tasdiqlamagan</p>
        )}
        {synthetic && (
          <p className="mt-2 rounded-[6px] bg-amber-50 px-3 py-2 text-[12.5px] text-amber">
            Bu bozorning maʼlumoti {detail.market.synthetic_share >= 0.999 ? "töliq" : "qisman"} sintetik: namuna dunyo, haqiqiy sotuvçilar haqida emas.
          </p>
        )}
      </header>

      <section className="print-avoid mt-6">
        <H2 n={1}>Xulosa</H2>
        {summary.isLoading ? (
          <Spinner className="size-5" />
        ) : (
          <p className="font-serif text-[15.5px] leading-[1.7] text-ink">{summary.data?.summary ?? "Xulosa tayyorlanmadi."}</p>
        )}
        <div className="mt-5 grid grid-cols-2 divide-x divide-rule rounded-[var(--radius-ctl)] border border-rule sm:grid-cols-5">
          <Fact label="Sotuvçilar" value={detail.sellers.length} />
          <Fact label="Signallar" value={signals.length} tone={signals.length ? "carmine" : undefined} />
          <Fact label="Tasdiqlangan" value={confirmed} tone={confirmed ? "turquoise" : undefined} />
          <Fact label="Kutilmoqda" value={pending} />
          <Fact label="Xavf" value={`${Math.round(detail.market.risk * 100)}%`} tone={riskLevel(detail.market.risk) === "high" ? "carmine" : undefined} />
        </div>
        <HarmBlock harm={detail.harm ?? summary.data?.harm} className="print-avoid mt-4" />
        {!detail.factor_ok && <p className="mt-2 text-[12.5px] text-amber">Dollar kursi olinmadi: narxlar kurs taʼsiridan tozalanmagan.</p>}
      </section>

      <section className="mt-8">
        <H2 n={2}>{detail.days.length < 2 ? "Narxlar" : "Grafiklar"}</H2>
        {detail.days.length < 2 ? (
          <div className="print-avoid">
            <TodayPrices detail={detail} />
          </div>
        ) : (
          <div className="space-y-8">
            <div className="print-avoid">
              <PriceChart detail={detail} selected={focus} height={260} />
            </div>
            <div className="print-avoid">
              <VolumeChart detail={detail} selected={focus} height={190} />
            </div>
            <div className="print-avoid">
              <RetailChart detail={detail} selected={focus} height={200} />
            </div>
          </div>
        )}
      </section>

      <section className="print-break mt-10">
        <H2 n={3}>Signallar</H2>
        {signals.length ? (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-ink text-left text-[12px] text-ink-faint">
                <th className="py-2 pr-3 font-semibold">Belgi</th>
                <th className="py-2 pr-3 font-semibold">Davr</th>
                <th className="py-2 pr-3 font-semibold">Xavf</th>
                <th className="py-2 pr-3 font-semibold">Moddalar</th>
                <th className="py-2 font-semibold">Qaror</th>
              </tr>
            </thead>
            <tbody>
              {signals.map((s) => (
                <tr key={s.id} className="print-avoid border-b border-rule align-top">
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-ink">{s.kind_label}</p>
                    <p className="mt-1 text-[12.5px] leading-snug text-ink-soft">{s.explanation}</p>
                    <p className="mt-1 text-[12px] text-ink-faint">{s.sellers.map((x) => x.name).join(", ")}</p>
                    <HarmInline harm={s.harm} className="mt-1" />
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 text-ink-soft tnum">
                    {formatDate(s.start)}
                    <br />
                    {formatDate(s.end)}
                  </td>
                  <td className="py-3 pr-3 text-ink-soft">
                    {SEVERITY_LABEL[s.severity]}
                    <br />
                    <span className="tnum">{Math.round(s.score * 100)}%</span>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 text-ink-soft">{s.law_refs.map((r) => `${r.split(":")[1]}-m.`).join(", ") || "—"}</td>
                  <td className="py-3">{s.decision === "pending" ? <span className="text-[12.5px] text-ink-faint">Kutilmoqda</span> : <Stamp decision={s.decision} date={s.reviewed_at} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-[14px] text-ink-soft">Davr mobaynida signal topilmadi.</p>
        )}
      </section>

      {involved.size > 0 && (
        <section className="print-avoid mt-8">
          <H2 n={4}>Sotuvçilar va aloqadorlik</H2>
          <ul className="grid gap-x-8 gap-y-1.5 text-[13.5px] sm:grid-cols-2">
            {[...involved.entries()]
              .sort((a, b) => b[1].n - a[1].n || (shareOf.get(b[0]) ?? 0) - (shareOf.get(a[0]) ?? 0))
              .map(([id, r]) => (
                <li key={id} className="flex justify-between gap-3 border-b border-rule/70 py-1">
                  <span className="truncate text-ink">
                    {r.name}
                    {r.synthetic && <span className="text-ink-faint"> (sintetik)</span>}
                  </span>
                  <span className="shrink-0 text-ink-soft tnum">
                    {r.n} signal · {Math.round((shareOf.get(id) ?? 0) * 100)}% hajm
                  </span>
                </li>
              ))}
          </ul>
          <p className="mt-4 text-[13px] font-semibold text-ink">Bir şaxslar guruhi belgilari (10-modda)</p>
          {pairs.length ? (
            <ul className="mt-1.5 space-y-1 text-[13.5px] text-ink-soft">
              {pairs.map((p) => (
                <li key={`${p.a}-${p.b}-${p.kind}`}>
                  {nameOf.get(p.a) ?? p.a} — {nameOf.get(p.b) ?? p.b}: {AFFILIATION_LABEL[p.kind] ?? p.kind}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-[13.5px] text-ink-soft">Reyestrda umumiy rahbar, taʼsisçi yoki manzil topilmadi.</p>
          )}
        </section>
      )}

      {laws.size > 0 && (
        <section className="print-avoid mt-8">
          <H2 n={5}>Qonun moddalari</H2>
          <ul className="space-y-2">
            {[...laws.values()].map((l) => (
              <li key={l.id}>
                <LawCitation law={l} />
                {/* the citation is a button (hidden on paper): print its label and the opening of the article */}
                <p className="hidden text-[13px] font-semibold text-ink print:block">{l.label}</p>
                {l.excerpt && <p className="mt-0.5 hidden text-[12px] text-ink-soft print:block">{l.excerpt.slice(0, 280)}…</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="mt-10 border-t border-rule pt-4 text-[12px] leading-relaxed text-ink-faint">
        Signal — tekşiriş uçun asos, huquqbuzarlik isboti emas. Narxning parallel ösişi kurs, import yoki soliq özgarişi kabi qonuniy sabablardan ham bölişi mumkin; yakuniy xulosani 32-modda
        tartibida ötkaziladigan tekşiriş beradi.
      </footer>
    </article>
  );
}
