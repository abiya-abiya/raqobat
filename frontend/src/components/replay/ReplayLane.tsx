/* The price lane. Every seller is one dot on its own stable row (rows sorted by the seller's median price),
   x is the price, the area is the volume offered. A fixed row per seller keeps the motion honest: between two
   days a dot can only move sideways, so a price change reads as a price change, trails stay clean, and a seller
   can be found by name at the left. (A beeswarm would also shift dots vertically between frames and make
   unrelated sellers look like they moved.) When 3+ sellers sit within 0.5% a purple column marks "one price". */
import { useMemo, useState } from "react";
import { full, compact, linear, niceTicks } from "../charts/scale";
import { INK, INK_FAINT, INK_SOFT, GRID } from "../charts/palette";
import type { ReplayEvent, ReplayMarket } from "../../lib/types";
import { useReducedMotion, useWidth } from "./hooks";
import { KIND_COLOR } from "./kinds";
import { focusRows, interpolate, priceRange, rowOrder, sameFrame } from "./lane";

const DOT = "#5b7bb0";
/** a market with more sellers shows those in events and the largest ones; the rest on request */
const MAX_ROWS = 14;
const BAND = "#9333ea";
const TOP = 24;
const AXIS_H = 34;

/** long names keep their end too: numbered sellers ("… MÇJ 3") stay apart */
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 6)}…${s.slice(-5)}` : s);

export function ReplayLane({ data, pos, events }: { data: ReplayMarket; pos: number; events: readonly ReplayEvent[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const { sellers } = data;
  const focus = useMemo(() => focusRows(data.frames, events, all ? Infinity : MAX_ROWS), [data.frames, events, all]);
  const frames = useMemo(() => {
    const keep = new Set(focus.shown);
    return data.frames.map((f) => ({ ...f, sellers: f.sellers.filter((x) => keep.has(x.id)) }));
  }, [data.frames, focus]);

  const rows = useMemo(() => rowOrder(frames), [frames]);
  const rowOf = useMemo(() => new Map(rows.map((id, i) => [id, i])), [rows]);
  const names = useMemo(() => new Map(sellers.map((s) => [s.id, s.name])), [sellers]);
  const range = useMemo(() => priceRange(frames), [frames]);
  const maxOffered = useMemo(() => Math.max(1, ...frames.flatMap((f) => f.sellers.map((s) => s.offered))), [frames]);

  const shown = reduced ? Math.round(pos) : pos;
  const day = Math.round(pos);
  const dots = useMemo(() => interpolate(frames, shown, 3), [frames, shown]);
  const groups = useMemo(() => sameFrame(interpolate(frames, day, 0).map((d) => ({ id: d.id, price: d.price }))), [frames, day]);
  const inBand = useMemo(() => new Set(groups.flatMap((g) => g.ids)), [groups]);
  const glow = useMemo(() => {
    const m = new Map<number, string>();
    for (const e of events) if (e.alert && e.day === frames[day]?.day) for (const id of e.sellers) m.set(id, KIND_COLOR[e.kind]);
    return m;
  }, [events, frames, day]);

  if (!range || !rows.length) return null;

  const n = rows.length;
  const rowH = Math.max(13, Math.min(22, Math.floor(320 / n)));
  const labelW = width >= 560 ? 176 : 0;
  const x0 = labelW + 14;
  const x1 = width - 18;
  const plotH = n * rowH;
  const height = TOP + plotH + AXIS_H;
  const sx = linear(range, [x0, x1]);
  const ticks = niceTicks(range[0], range[1], width < 560 ? 4 : 7).filter((t) => t >= range[0] && t <= range[1]);
  const yOf = (id: number) => TOP + (rowOf.get(id) ?? 0) * rowH + rowH / 2;
  const rMax = Math.min(rowH * 0.62, 13);
  const radius = (offered: number) => Math.max(2.6, rMax * Math.sqrt(Math.max(0, offered) / maxOffered));

  const i0 = Math.floor(shown + 1e-9);
  const i1 = Math.min(frames.length - 1, i0 + 1);
  const t = i1 === i0 ? 0 : shown - i0;
  const a = frames[i0]?.index;
  const b = frames[i1]?.index;
  const indexNow = a != null && b != null ? a + (b - a) * t : (a ?? b ?? null);

  const hovered = hover !== null ? dots.find((d) => d.id === hover) : undefined;
  const hoverSold = hover !== null ? frames[day]?.sellers.find((s) => s.id === hover)?.sold : undefined;

  return (
    <div ref={ref} className="relative">
      <svg width={width} height={height} role="img" aria-label="Sotuvçilar narxi: har bir nuqta bir sotuvçi" className="block select-none">
        {/* row stripes and seller names */}
        {rows.map((id, i) => {
          const y = TOP + i * rowH;
          const isGlow = glow.has(id);
          return (
            <g key={id} onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover((h) => (h === id ? null : h))}>
              <rect x={0} y={y} width={width} height={rowH} fill={hover === id ? "#eef3fb" : i % 2 ? "transparent" : "#f7f9fc"} />
              {labelW > 0 && (
                <text x={labelW} y={y + rowH / 2} dy="0.34em" textAnchor="end" fontSize={11.5} fill={isGlow ? INK : INK_SOFT} fontWeight={isGlow ? 650 : 400}>
                  {clip(names.get(id) ?? `#${id}`, 22)}
                </text>
              )}
            </g>
          );
        })}

        {/* vertical grid and axis */}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={sx(v)} x2={sx(v)} y1={TOP} y2={TOP + plotH} stroke={GRID} />
            <text x={sx(v)} y={TOP + plotH + 16} textAnchor="middle" fontSize={11} fill={INK_FAINT} className="tnum">
              {compact(v)}
            </text>
          </g>
        ))}
        <text x={x1} y={TOP + plotH + 30} textAnchor="end" fontSize={11} fill={INK_FAINT}>
          narx, söm{data.market.unit ? ` / ${data.market.unit}` : ""}
        </text>

        {/* "one price" columns */}
        {groups.map((g) => {
          const members = dots.filter((d) => g.ids.includes(d.id));
          if (!members.length) return null;
          const lo = Math.min(...members.map((d) => sx(d.price))) - 9;
          const hi = Math.max(...members.map((d) => sx(d.price))) + 9;
          return (
            <g key={g.ids.join("-")} className="replay-band-in">
              <rect x={lo} y={TOP - 6} width={hi - lo} height={plotH + 12} rx={6} fill={BAND} fillOpacity={0.1} stroke={BAND} strokeOpacity={0.4} strokeDasharray="4 3" />
              <text x={(lo + hi) / 2} y={TOP - 11} textAnchor="middle" fontSize={11.5} fontWeight={650} fill={BAND}>
                bir narx · {g.ids.length}
              </text>
            </g>
          );
        })}

        {/* the market index */}
        {indexNow !== null && (
          <g>
            <line x1={sx(indexNow)} x2={sx(indexNow)} y1={TOP - 4} y2={TOP + plotH} stroke={INK} strokeOpacity={0.55} strokeDasharray="2 4" />
            <text x={sx(indexNow) + 4} y={TOP + plotH - 3} fontSize={10.5} fill={INK_SOFT}>
              indeks
            </text>
          </g>
        )}

        {/* trails */}
        {dots.map((d) => {
          if (!d.trail.length) return null;
          const y = yOf(d.id);
          const pts = [...d.trail.map(sx), sx(d.price)];
          return (
            <g key={`t${d.id}`} opacity={d.alpha}>
              <polyline points={pts.map((x) => `${x},${y}`).join(" ")} fill="none" stroke={DOT} strokeOpacity={0.28} strokeWidth={2} strokeLinecap="round" />
              {d.trail.map((p, k) => (
                <circle key={k} cx={sx(p)} cy={y} r={radius(d.offered) * 0.55} fill={DOT} fillOpacity={0.1 + 0.08 * (k + 1)} />
              ))}
            </g>
          );
        })}

        {/* dots */}
        {dots.map((d) => {
          const y = yOf(d.id);
          const x = sx(d.price);
          const g = glow.get(d.id);
          const r = radius(d.offered);
          return (
            <g key={d.id} opacity={d.alpha} onMouseEnter={() => setHover(d.id)} onMouseLeave={() => setHover((h) => (h === d.id ? null : h))}>
              {g && (
                <>
                  <circle cx={x} cy={y} r={r + 7} fill={g} fillOpacity={0.2} className="replay-pulse" style={{ transformOrigin: `${x}px ${y}px` }} />
                  <circle cx={x} cy={y} r={r + 3} fill="none" stroke={g} strokeWidth={2} />
                </>
              )}
              <circle cx={x} cy={y} r={r} fill={inBand.has(d.id) ? BAND : DOT} fillOpacity={0.9} stroke="#fff" strokeWidth={1.2} />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute z-10 w-max max-w-[260px] -translate-x-1/2 rounded-[var(--radius-ctl)] bg-night px-2.5 py-1.5 text-[12px] leading-snug text-white shadow-lg"
          style={{ left: Math.min(Math.max(sx(hovered.price), 110), width - 110), top: Math.max(0, yOf(hovered.id) - rowH - 44) }}
        >
          <p className="font-semibold">{names.get(hovered.id) ?? `#${hovered.id}`}</p>
          <p className="tnum">
            {full(hovered.price)} söm · taklif {full(hovered.offered)}
            {hoverSold !== undefined ? ` · sotildi ${full(hoverSold)}` : ""}
          </p>
        </div>
      )}

      {(focus.hidden > 0 || all) && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 text-[12.5px] font-medium text-cobalt hover:underline">
          {all ? `Faqat signaldagi va eng yirik ${MAX_ROWS} sotuvçi` : `Yana ${focus.hidden} sotuvçi körsatilmagan: barçasini körsatiş`}
        </button>
      )}
      <ul className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-ink-soft" aria-label="Belgilar izohi">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: DOT }} aria-hidden /> sotuvçi (nuqta kattaligi: taklif hajmi)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-sm border border-dashed" style={{ borderColor: BAND, background: "rgb(147 51 234 / 0.1)" }} aria-hidden /> bir narx: 3+ sotuvçi ±0,5% içida
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-full border-2" style={{ borderColor: KIND_COLOR.moved_together, background: "rgb(184 48 43 / 0.2)" }} aria-hidden /> signalda qatnaşgan
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dotted border-ink/60" aria-hidden /> bozor indeksi
        </li>
      </ul>
    </div>
  );
}
