import * as Tooltip from "@radix-ui/react-tooltip";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Link } from "react-router-dom";
import { BarList } from "../components/charts/BarList";
import { RadarHeader } from "../components/radar/RadarHeader";
import { EmptyState, ErrorNote, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { percent } from "../lib/format";
import { SEVERITY_LABEL, SEVERITY_TONE, SIGNAL_KIND_LABEL } from "../lib/labels";
import type { RadarStats, Severity, Stats } from "../lib/types";

function Panel({ title, note, children, className }: { title: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={clsx("rounded-[var(--radius-panel)] border border-rule bg-sheet p-6", className)}>
      <h2 className="text-[16px] font-semibold">{title}</h2>
      {note && <p className="mt-0.5 text-[13.5px] text-ink-faint">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function SeverityBar({ data }: { data: Stats["by_severity"] }) {
  const order: Severity[] = ["high", "medium", "low"];
  const total = order.reduce((s, k) => s + (data[k] ?? 0), 0);
  if (!total) return <p className="text-[14px] text-ink-soft">Hali maʼlumot yöq.</p>;
  return (
    <div>
      <div className="flex h-4 gap-[2px] overflow-hidden rounded-[4px]" role="img" aria-label="Jiddiylik böyiça taqsimot">
        {order.map((k) =>
          data[k] ? <div key={k} className={SEVERITY_TONE[k].bar} style={{ flexGrow: data[k] }} title={`${SEVERITY_LABEL[k]}: ${data[k]}`} /> : null,
        )}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
        {order.map((k) => (
          <li key={k} className="flex items-center gap-2 text-[14px]">
            <span className={clsx("size-2.5 rounded-[3px]", SEVERITY_TONE[k].bar)} aria-hidden />
            <span className="text-ink-soft">{SEVERITY_LABEL[k]}</span>
            <span className="font-semibold tnum">{data[k] ?? 0}</span>
            <span className="text-ink-faint tnum">{percent((data[k] ?? 0) / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Decisions({ data }: { data: Stats["by_decision"] }) {
  const confirmed = data.confirmed ?? 0;
  const rejected = data.rejected ?? 0;
  const pending = data.pending ?? 0;
  const total = confirmed + rejected + pending;
  const reviewed = confirmed + rejected;
  return (
    <div>
      <dl className="grid grid-cols-3 gap-4">
        {[
          ["Tasdiqlangan", confirmed, "text-turquoise"],
          ["Rad etilgan", rejected, "text-ink"],
          ["Kutilmoqda", pending, "text-ink"],
        ].map(([label, n, tone]) => (
          <div key={label as string}>
            <dt className="text-[13.5px] text-ink-soft">{label}</dt>
            <dd className={clsx("text-[26px] font-semibold", tone as string)}>{n as number}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4">
        <div className="flex items-center justify-between text-[13px] text-ink-soft">
          <span>Inspektor körib çiqqan</span>
          <span className="tnum">{percent(total ? reviewed / total : 0)}</span>
        </div>
        <div className="mt-1.5 h-2 rounded-r-[4px] bg-porcelain">
          <div className="h-full rounded-r-[4px] bg-cobalt" style={{ width: `${total ? (reviewed / total) * 100 : 0}%` }} />
        </div>
      </div>
    </div>
  );
}

/** Radar benchmark: per metric a hollow dot at the worst seed and a filled dot at the mean (0..1). */
function RadarBench({ bench }: { bench: NonNullable<RadarStats["benchmark"]> }) {
  const rows: [string, string, number, number][] = [
    ["Aniqlik (precision)", "Signallarning qançasi haqiqatan ekilgan holatga töğri keldi", bench.precision_min, bench.precision_mean],
    ["Töliqlik (recall)", "Ekilgan holatlarning qançasi topildi", bench.recall_min, bench.recall_mean],
  ];
  const kinds = Object.entries(bench.by_kind).map(([k, v]) => ({ label: SIGNAL_KIND_LABEL[k] ?? k, value: v.found, planted: v.planted }));
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div>
        <ul className="flex items-center gap-5 text-[13.5px] text-ink-soft" aria-label="Belgilar">
          <li className="flex items-center gap-2">
            <span className="size-3 rounded-full bg-cobalt" aria-hidden /> Örtaça
          </li>
          <li className="flex items-center gap-2">
            <span className="size-3 rounded-full border-2 border-cobalt bg-sheet" aria-hidden /> Eng yomon uriniş
          </li>
        </ul>
        <ul className="mt-5 space-y-5">
          {rows.map(([label, hint, lo, mean]) => (
            <li key={label}>
              <div className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="font-medium text-ink">{label}</span>
                <span className="font-semibold tnum">
                  {percent(mean)} <span className="font-normal text-ink-faint">(min {percent(lo)})</span>
                </span>
              </div>
              <p className="text-[12.5px] text-ink-faint">{hint}</p>
              <div className="relative mt-2 h-3" role="img" aria-label={`${label}: örtaça ${percent(mean)}, eng yomoni ${percent(lo)}`}>
                <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-rule" />
                <div className="absolute top-1/2 h-[2px] -translate-y-1/2 bg-cobalt/60" style={{ left: `${lo * 100}%`, width: `${Math.max(0, mean - lo) * 100}%` }} />
                <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cobalt bg-sheet" style={{ left: `${lo * 100}%` }} />
                <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cobalt ring-2 ring-sheet" style={{ left: `${mean * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-rule pt-4">
          <div>
            <dt className="text-[12.5px] text-ink-soft">Urinişlar</dt>
            <dd className="text-[22px] font-semibold tnum">{bench.seeds[1] - bench.seeds[0] + 1}</dd>
          </div>
          <div>
            <dt className="text-[12.5px] text-ink-soft">Begunoh hodisada xato signal</dt>
            <dd className={clsx("text-[22px] font-semibold tnum", bench.fp_innocent_total ? "text-carmine" : "text-turquoise")}>{bench.fp_innocent_total}</dd>
          </div>
          <div>
            <dt className="text-[12.5px] text-ink-soft">Topiş keçikişi (mediana)</dt>
            <dd className="text-[22px] font-semibold tnum">{bench.median_delay_days === null ? "—" : `${String(bench.median_delay_days).replace(".", ",")} kun`}</dd>
          </div>
        </dl>
      </div>
      <div>
        <p className="mb-4 text-[13.5px] text-ink-soft">Belgi turlari böyiça topilgan holatlar (ekilganidan)</p>
        <BarList rows={kinds} total={kinds.reduce((a, k) => a + k.planted, 0)} unit="ta topildi" />
      </div>
    </div>
  );
}

/** Radar statistics: what the screens found and what the inspector decided, then the benchmark. */
export function StatsPage() {
  const stats = useQuery({ queryKey: ["radar", "stats"], queryFn: api.radar.stats });
  const overview = useQuery({ queryKey: ["radar", "overview"], queryFn: api.radar.overview });
  const r = stats.data;
  const header = (
    <RadarHeader
      title="Statistika"
      lead="Radar topgan signallar, inspektor qarorlari va radarning öz sintetik dunyomizdagi aniqligi."
    />
  );
  if (!r)
    return (
      <>
        {header}
        {stats.error ? <ErrorNote error={stats.error} /> : <Spinner className="size-5" />}
      </>
    );
  const titles = new Map((overview.data?.markets ?? []).map((m) => [m.code, m.title]));
  const total = Object.values(r.by_kind).reduce((a, b) => a + b, 0);
  const kinds = Object.entries(r.by_kind)
    .map(([k, v]) => ({ label: SIGNAL_KIND_LABEL[k] ?? k, value: v }))
    .sort((a, b) => b.value - a.value);
  const markets = Object.entries(r.by_market)
    .map(([k, v]) => ({ label: titles.get(k) ?? k, value: v }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);
  return (
    <Tooltip.Provider>
      {header}
      {total === 0 ? (
        <section className="rounded-[var(--radius-panel)] border border-rule bg-sheet">
          <EmptyState title="Hali signal yöq">
            Signallar paydo bölgaç bu yerda ularning turlari, bozorlari va inspektor qarorlari körinadi.{" "}
            <Link to="/radar" className="font-medium text-cobalt hover:underline">
              Radarga qaytiş
            </Link>
          </EmptyState>
        </section>
      ) : (
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Belgi turlari böyiça" note="Signallar soni">
          <BarList rows={kinds} total={total} />
        </Panel>
        <Panel title="Bozorlar böyiça" note="Eng köp signal çiqqan 8 ta bozor">
          <BarList rows={markets} total={total} />
        </Panel>
        <Panel title="Xavf darajasi">
          <SeverityBar data={r.by_severity} />
        </Panel>
        <Panel title="Inspektor qarorlari">
          <Decisions data={r.by_decision} />
        </Panel>
      </div>
      )}
      <Panel
        title="Radar aniqligi (benchmark)"
        note={
          r.benchmark
            ? `Öz sintetik dunyomizda ${r.benchmark.seeds[1] - r.benchmark.seeds[0] + 1} ta uriniş: har birida kartel, narx qotişi, ustun mavqe va çakana asimmetriya ekilgan, yonida begunoh hodisalar (mavsumiy ösiş, kurs sakraşi). Bu real bozor natijasi emas. Qayta işga tuşiriş: python scripts/radar_bench.py`
            : undefined
        }
        className="mt-6"
      >
        {r.benchmark ? (
          <RadarBench bench={r.benchmark} />
        ) : (
          <EmptyState title="Radar benchmark hali işga tuşirilmagan" className="!px-0 !py-2">
            python scripts/radar_bench.py buyruği sintetik dunyoda aniqlik, töliqlik va topiş keçikişini hisoblaydi.
          </EmptyState>
        )}
      </Panel>
    </Tooltip.Provider>
  );
}
