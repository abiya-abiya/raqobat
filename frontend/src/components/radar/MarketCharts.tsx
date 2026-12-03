/* The market's three charts, shared by the "Grafiklar" tab and the printable report:
   seller prices against the market index, offered against sold volume, and the wholesale index
   against retail prices by region (both rebased to 100, since they are in different units). */
import { useMemo } from "react";
import type { RadarMarketDetail, RadarSignal } from "../../lib/types";
import { EMPHASIS, SERIES, seriesColor } from "../charts/palette";
import { compact, full } from "../charts/scale";
import { TimeChart } from "../charts/TimeChart";
import type { TimeBand, TimeSeries } from "../charts/TimeChart";

const som = (v: number) => `${full(v)} söm`;
const idx = (v: number) => full(v);

export function signalBands(signals: RadarSignal[], selectedId: number | null, onSelect?: (id: number) => void): TimeBand[] {
  // the selected window is drawn last, so it sits on top of any overlapping one
  return [...signals]
    .sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId))
    .map((s) => ({
      start: s.start,
      end: s.end,
      tone: s.decision === "rejected" ? "low" : s.severity,
      label: s.kind_label,
      onClick: onSelect ? () => onSelect(s.id) : undefined,
    }));
}

/** Rebased to 100 at the first defined value; null stays a gap. */
function rebase(values: (number | null)[]): (number | null)[] {
  const first = values.find((v) => v !== null && v !== 0);
  return first ? values.map((v) => (v === null ? null : (v / first) * 100)) : values.map(() => null);
}

export function PriceChart({
  detail,
  selected,
  onSelect,
  height = 320,
}: {
  detail: RadarMarketDetail;
  selected: RadarSignal | null;
  onSelect?: (id: number) => void;
  height?: number;
}) {
  const mixed = ![0, 1].includes(detail.market.synthetic_share);
  const series = useMemo<TimeSeries[]>(() => {
    // the selected signal's sellers take the categorical slots in a fixed order; a ninth stays grey
    const slot = new Map((selected?.sellers ?? []).map((s, i) => [s.id, i]));
    const rows: TimeSeries[] = detail.sellers
      .filter((s) => detail.price[String(s.id)])
      .map((s) => ({
        id: `s${s.id}`,
        label: s.name,
        values: detail.price[String(s.id)],
        kind: "line",
        color: slot.has(s.id) && slot.get(s.id)! < SERIES.length ? seriesColor(slot.get(s.id)!) : undefined,
        synthetic: mixed && s.synthetic,
      }));
    rows.push({ id: "index", label: "Bozor indeksi", values: detail.index, kind: "line", color: EMPHASIS, emphasis: true });
    return rows;
  }, [detail, selected, mixed]);
  const n = detail.days.length;
  return (
    <TimeChart
      title="Sotuvçilar narxi va bozor indeksi"
      subtitle={`Birjadagi boşlanğiç narx, söm / ${detail.market.unit || "birlik"}. ${
        selected ? `Rangli: «${selected.kind_label}» signalidagi sotuvçilar.` : "Signalni tanlang: uning sotuvçilari rangda körinadi."
      } ${n} savdo kuni; uzilgan çiziq: sotuvçi u kuni lot çiqarmagan.`}
      days={detail.days}
      boundary={detail.history?.real_from}
      series={series}
      bands={signalBands(detail.signals, selected?.id ?? null, onSelect)}
      yFormat={compact}
      valueFormat={som}
      mutedLabel="Boşqa sotuvçilar"
      height={height}
    />
  );
}

export function VolumeChart({ detail, selected, height = 220 }: { detail: RadarMarketDetail; selected: RadarSignal | null; height?: number }) {
  const offered = useMemo(
    () => detail.days.map((_, i) => Object.values(detail.offered).reduce((sum, v) => sum + (v[i] ?? 0), 0) || null),
    [detail],
  );
  const unit = detail.market.unit || "birlik";
  return (
    <TimeChart
      title="Taklif va sotuv hajmi"
      subtitle={`Kunlik, ${unit}. Taklif tuşib, sotilgan uluşi yuqori qolsa, hajm uşlab qolingan bölişi mumkin.`}
      days={detail.days}
      boundary={detail.history?.real_from}
      series={[
        { id: "offered", label: "Taklif qilingan", values: offered, kind: "bar", color: SERIES[0] },
        { id: "sold", label: "Sotilgan", values: detail.sold.map((v) => v || null), kind: "bar", color: SERIES[1] },
      ]}
      bands={signalBands(detail.signals.filter((s) => s.kind === "supply_withholding" || s.id === selected?.id), selected?.id ?? null)}
      valueFormat={(v) => `${full(v)} ${unit}`}
      zero
      height={height}
    />
  );
}

export function RetailChart({ detail, selected, height = 240 }: { detail: RadarMarketDetail; selected: RadarSignal | null; height?: number }) {
  const series = useMemo<TimeSeries[]>(() => {
    const stuck = new Set(detail.signals.filter((s) => s.kind === "pass_through").map((s) => s.evidence.region));
    // regions with a retail signal take the colour slots; the rest stay grey
    let slot = 0;
    const rows: TimeSeries[] = Object.keys(detail.retail)
      .sort()
      .map((r) => ({
        id: `r-${r}`,
        label: r,
        values: rebase(detail.retail[r]),
        kind: "line",
        color: stuck.has(r) && slot < SERIES.length ? SERIES[slot++] : undefined,
      }));
    if (!rows.length) return rows;
    rows.push({ id: "index", label: "Ulgurji indeks", values: rebase(detail.index), kind: "line", color: EMPHASIS, emphasis: true });
    return rows;
  }, [detail]);
  if (!series.length) return null;
  return (
    <TimeChart
      title="Ulgurji narx va çakana narx"
      subtitle="Ikkalasi ham davr boşida 100 ga keltirilgan. Ulgurji narx tuşganda çakana tuşmasa, viloyat rangda körsatiladi."
      days={detail.days}
      boundary={detail.history?.real_from}
      series={series}
      bands={signalBands(
        detail.signals.filter((s) => s.kind === "pass_through" || s.id === selected?.id),
        selected?.id ?? null,
      )}
      yFormat={idx}
      valueFormat={(v) => full(v)}
      mutedLabel="Boşqa viloyatlar"
      height={height}
    />
  );
}

