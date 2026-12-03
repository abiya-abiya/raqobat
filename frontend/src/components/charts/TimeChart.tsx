/* A time chart drawn in plain SVG: price lines or volume columns over trading days, signal windows
   as tinted bands behind them, a crosshair that snaps to the nearest day and lists every series,
   and a "Jadval" switch that shows the same numbers as a table. One y-axis only: a caller with two
   measures of different scale draws two charts. */
import clsx from "clsx";
import { Table2, ChartLine } from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { formatDate } from "../../lib/format";
import { BOUNDARY_LABEL, boundaryIndex } from "../../lib/history";
import { AXIS, BAND, GRID, INK_FAINT, MUTED } from "./palette";
import { compact, dayLabel, extent, full, linear, nearest, niceTicks, runs } from "./scale";

export interface TimeSeries {
  id: string;
  label: string;
  values: (number | null)[];
  kind: "line" | "bar";
  /** no colour: drawn as a quiet grey line and grouped under `mutedLabel` in the legend */
  color?: string;
  /** the series the story is about: thicker, with an end dot and an end label */
  emphasis?: boolean;
  /** invented data: drawn dashed, marked in the legend and the tooltip */
  synthetic?: boolean;
}

export interface TimeBand {
  start: string;
  end: string;
  tone: "high" | "medium" | "low";
  label: string;
  onClick?: () => void;
}

export interface TimeChartProps {
  title: string;
  subtitle?: string;
  days: string[];
  series: TimeSeries[];
  bands?: TimeBand[];
  /** axis ticks; the tooltip and table use `valueFormat` */
  yFormat?: (v: number) => string;
  valueFormat?: (v: number) => string;
  height?: number;
  /** legend entry for the uncoloured series */
  mutedLabel?: string;
  /** start the y-axis at zero (always true when there are columns) */
  zero?: boolean;
  /** first real day of a market with synthetic history: a dashed line there, the history side tinted */
  boundary?: string | null;
  className?: string;
}

const M = { top: 14, bottom: 26, left: 58 };
const MAX_TIP_ROWS = 9;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function LineKey({ color, dashed, bar }: { color: string; dashed?: boolean; bar?: boolean }) {
  return bar ? (
    <i className="inline-block size-2.5 shrink-0 rounded-[2px]" style={{ background: color }} aria-hidden />
  ) : (
    <i className="inline-block w-4 shrink-0" style={{ borderTop: `2px ${dashed ? "dashed" : "solid"} ${color}` }} aria-hidden />
  );
}

export function TimeChart({
  title,
  subtitle,
  days,
  series,
  bands = [],
  yFormat = compact,
  valueFormat,
  height = 280,
  mutedLabel = "Boşqa sotuvçilar",
  zero,
  boundary,
  className,
}: TimeChartProps) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const titleId = useId();
  const fmt = valueFormat ?? (yFormat === compact ? full : yFormat);

  const hasBars = series.some((s) => s.kind === "bar");
  const ends = series.filter((s) => s.emphasis && s.kind === "line");
  const right = ends.length && ends.length <= 3 ? 104 : 14;
  const plotW = Math.max(10, width - M.left - right);
  const plotH = height - M.top - M.bottom;
  const n = days.length;

  const geo = useMemo(() => {
    const ext = extent(series.map((s) => s.values));
    let [lo, hi] = ext ?? [0, 1];
    if (zero || hasBars) lo = Math.min(0, lo);
    const ticks = niceTicks(lo, hi, Math.max(3, Math.round(plotH / 56)));
    const y = linear([ticks[0], ticks[ticks.length - 1]], [M.top + plotH, M.top]);
    const slot = n ? plotW / n : plotW;
    // columns sit in the middle of their day slot; lines run through the same centres
    const x = (i: number) => M.left + slot * (i + 0.5);
    return { ticks, y, x, slot };
  }, [series, zero, hasBars, plotH, plotW, n]);

  const xTicks = useMemo(() => {
    const want = Math.max(2, Math.floor(plotW / 84));
    const step = Math.max(1, Math.ceil(n / want));
    const out: number[] = [];
    for (let i = n - 1; i >= 0; i -= step) out.unshift(i);
    return out;
  }, [plotW, n]);

  const cut = boundaryIndex(days, boundary);
  const dayIndex = useMemo(() => new Map(days.map((d, i) => [d, i])), [days]);
  const bandRects = bands
    .map((b) => {
      const a = dayIndex.get(b.start) ?? days.findIndex((d) => d >= b.start);
      let z = dayIndex.get(b.end);
      if (z === undefined) {
        const after = days.findIndex((d) => d > b.end);
        z = after < 0 ? n - 1 : after - 1;
      }
      if (a < 0 || z < a) return null;
      const x0 = geo.x(a) - geo.slot / 2;
      const x1 = geo.x(z) + geo.slot / 2;
      return { ...b, a, z, x0, w: x1 - x0 };
    })
    .filter((b): b is NonNullable<typeof b> => !!b);
  // band labels take one of two rows; a label that fits neither is left to the tooltip
  const labelRow = new Map<(typeof bandRects)[number], number>();
  const rowEnd = [-Infinity, -Infinity];
  for (const b of [...bandRects].sort((p, q) => p.x0 - q.x0)) {
    const w = Math.min(b.label.length * 6.2 + 12, Math.max(b.w, 0));
    if (b.w < 70) continue;
    const row = rowEnd.findIndex((end) => b.x0 >= end + 4);
    if (row < 0) continue;
    labelRow.set(b, row);
    rowEnd[row] = b.x0 + w;
  }

  const colourOf = (s: TimeSeries) => s.color ?? MUTED;
  // quiet series first, so coloured lines and the emphasis line sit on top
  const ordered = [...series].sort((a, b) => Number(!!a.color) - Number(!!b.color) || Number(!!a.emphasis) - Number(!!b.emphasis));
  const bars = series.filter((s) => s.kind === "bar");
  const barW = Math.min(24, Math.max(1, (geo.slot - 2) / Math.max(1, bars.length)));

  const linePath = (vals: (number | null)[]) =>
    runs(vals)
      .map(([a, b]) => {
        if (a === b) return "";
        let d = "";
        for (let i = a; i <= b; i++) d += `${i === a ? "M" : "L"}${geo.x(i).toFixed(1)},${geo.y(vals[i] as number).toFixed(1)}`;
        return d;
      })
      .join("");

  const barPath = (x: number, v: number) => {
    const base = geo.y(Math.max(0, geo.ticks[0]));
    const top = geo.y(v);
    const h = base - top;
    if (h <= 0.5) return "";
    const r = Math.min(4, barW / 2, h);
    return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + barW - r}Q${x + barW},${top} ${x + barW},${top + r}V${base}Z`;
  };

  // end labels: one per emphasised line, dropped when two would collide (the legend still names them)
  const endLabels = (() => {
    if (!right || right < 20) return [];
    const out = ends
      .map((s) => {
        const last = s.values.length - 1 - [...s.values].reverse().findIndex((v) => v !== null);
        if (last >= s.values.length) return null;
        return { s, i: last, y: geo.y(s.values[last] as number) };
      })
      .filter((e): e is NonNullable<typeof e> => !!e)
      .sort((a, b) => a.y - b.y);
    return out.some((e, k) => k > 0 && e.y - out[k - 1].y < 14) ? [] : out;
  })();

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    if (px < M.left - 8 || px > M.left + plotW + 8) return setHover(null);
    setHover(nearest(px, geo.x(0), geo.x(n - 1), n));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!n) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const d = e.key === "ArrowLeft" ? -1 : 1;
      setHover((h) => Math.min(n - 1, Math.max(0, (h ?? n - 1) + (h === null ? 0 : d))));
    } else if (e.key === "Home") setHover(0);
    else if (e.key === "End") setHover(n - 1);
    else if (e.key === "Escape") setHover(null);
  };

  const coloured = series.filter((s) => s.color);
  const muted = series.filter((s) => !s.color);
  const showLegend = series.length > 1;

  const tip = (() => {
    if (hover === null) return null;
    const rows = series
      .map((s) => ({ s, v: s.values[hover] }))
      .filter((r): r is { s: TimeSeries; v: number } => r.v !== null && r.v !== undefined)
      .sort((a, b) => Number(!!b.s.emphasis) - Number(!!a.s.emphasis) || Number(!!b.s.color) - Number(!!a.s.color) || b.v - a.v);
    const inBands = bandRects.filter((b) => hover >= b.a && hover <= b.z);
    const x = geo.x(hover);
    const flip = x > M.left + plotW * 0.6;
    return { rows, inBands, x, flip };
  })();

  const empty = !n || !series.some((s) => s.values.some((v) => v !== null));

  return (
    <figure className={clsx("min-w-0", className)} aria-labelledby={titleId}>
      <figcaption className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 id={titleId} className="text-[15px] font-semibold text-ink">
            {title}
          </h3>
          {subtitle && <p className="mt-0.5 text-[13px] text-ink-faint">{subtitle}</p>}
        </div>
        {!empty && (
          <button
            type="button"
            onClick={() => setTable((t) => !t)}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-ctl)] px-2 py-1 text-[12.5px] font-semibold text-ink-soft ring-1 ring-rule transition-colors hover:bg-porcelain hover:text-ink"
            aria-pressed={table}
          >
            {table ? <ChartLine className="size-3.5" aria-hidden /> : <Table2 className="size-3.5" aria-hidden />}
            {table ? "Grafik" : "Jadval"}
          </button>
        )}
      </figcaption>

      {showLegend && !table && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-ink-soft">
          {coloured.map((s) => (
            <li key={s.id} className="flex items-center gap-1.5">
              <LineKey color={s.color!} dashed={s.synthetic && s.kind === "line"} bar={s.kind === "bar"} />
              <span className={clsx(s.emphasis && "font-semibold text-ink")}>{s.label}</span>
              {s.synthetic && <span className="text-ink-faint">(sintetik)</span>}
            </li>
          ))}
          {muted.length > 0 && (
            <li className="flex items-center gap-1.5">
              <LineKey color={MUTED} bar={muted[0].kind === "bar"} />
              {mutedLabel} ({muted.length})
            </li>
          )}
        </ul>
      )}

      <div ref={box} className="relative mt-3" style={{ height: table ? undefined : height }}>
        {empty ? (
          <p className="grid h-full place-items-center rounded-[var(--radius-ctl)] bg-porcelain/60 text-[13.5px] text-ink-faint">Bu davr uçun maʼlumot yöq.</p>
        ) : table ? (
          <DataTable days={days} series={series} fmt={fmt} />
        ) : (
          width > 0 && (
            <>
              <svg
                width={width}
                height={height}
                role="img"
                aria-label={`${title}. ${n} savdo kuni, ${series.length} qator. Raqamlar «Jadval» tugmasida; strelkalar kunlar böyiça yuradi.`}
                tabIndex={0}
                className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-cobalt/50 rounded-[6px]"
                onPointerMove={onMove}
                onPointerLeave={() => setHover(null)}
                onKeyDown={onKey}
                onBlur={() => setHover(null)}
              >
                {/* synthetic history | real data */}
                {cut !== null && (
                  <g pointerEvents="none" aria-label={BOUNDARY_LABEL}>
                    <rect x={M.left} y={M.top} width={Math.max(0, geo.x(cut) - geo.slot / 2 - M.left)} height={plotH} fill={INK_FAINT} opacity={0.07} />
                    <line
                      x1={geo.x(cut) - geo.slot / 2}
                      x2={geo.x(cut) - geo.slot / 2}
                      y1={M.top}
                      y2={M.top + plotH}
                      stroke="#16213b"
                      strokeOpacity={0.55}
                      strokeDasharray="5 4"
                      strokeWidth={1.25}
                    />
                    {/* the label sits on the side with room, at the very top above the signal labels */}
                    <text
                      x={geo.x(cut) - geo.slot / 2 + (geo.x(cut) - geo.slot / 2 - M.left > 190 ? -6 : 6)}
                      y={M.top - 3}
                      textAnchor={geo.x(cut) - geo.slot / 2 - M.left > 190 ? "end" : "start"}
                      fontSize={10.5}
                      fontWeight={600}
                      fill={INK_FAINT}
                    >
                      {BOUNDARY_LABEL}
                    </text>
                  </g>
                )}

                {/* signal windows */}
                {bandRects.map((b) => (
                  <g
                    key={`${b.start}-${b.label}`}
                    className={clsx(b.onClick && "cursor-pointer")}
                    onClick={b.onClick}
                    role={b.onClick ? "button" : undefined}
                    aria-label={b.onClick ? `${b.label}: ${formatDate(b.start)} – ${formatDate(b.end)}` : undefined}
                  >
                    <rect x={b.x0} y={M.top} width={b.w} height={plotH} fill={BAND[b.tone]} opacity={0.08} />
                    <rect x={b.x0} y={M.top} width={b.w} height={3} rx={1.5} fill={BAND[b.tone]} opacity={0.75} />
                    {labelRow.has(b) && (
                      <text x={b.x0 + 6} y={M.top + 16 + labelRow.get(b)! * 14} fontSize={11} fontWeight={600} fill={INK_FAINT}>
                        {b.label.length * 6 > b.w - 10 ? `${b.label.slice(0, Math.max(3, Math.floor((b.w - 16) / 6)))}…` : b.label}
                      </text>
                    )}
                  </g>
                ))}

                {/* grid and y-axis */}
                {geo.ticks.map((t, k) => (
                  <g key={t}>
                    <line x1={M.left} x2={M.left + plotW} y1={geo.y(t)} y2={geo.y(t)} stroke={k === 0 ? AXIS : GRID} strokeWidth={1} shapeRendering="crispEdges" />
                    <text x={M.left - 8} y={geo.y(t)} dy="0.32em" textAnchor="end" fontSize={11.5} fill={INK_FAINT} className="tnum">
                      {yFormat(t)}
                    </text>
                  </g>
                ))}
                {xTicks.map((i) => (
                  <text key={i} x={geo.x(i)} y={height - 8} textAnchor="middle" fontSize={11.5} fill={INK_FAINT} className="tnum">
                    {dayLabel(days[i])}
                  </text>
                ))}

                {/* columns */}
                {bars.map((s, k) =>
                  s.values.map((v, i) =>
                    v === null || v === undefined ? null : (
                      <path
                        key={`${s.id}-${i}`}
                        d={barPath(geo.x(i) - (barW * bars.length) / 2 + k * barW, v)}
                        fill={colourOf(s)}
                        opacity={hover === null || hover === i ? 1 : 0.55}
                      />
                    ),
                  ),
                )}

                {/* lines: quiet ones first */}
                {ordered
                  .filter((s) => s.kind === "line")
                  .map((s) => (
                    <path
                      key={s.id}
                      d={linePath(s.values)}
                      fill="none"
                      stroke={colourOf(s)}
                      strokeWidth={s.emphasis ? 2.5 : s.color ? 2 : 1.25}
                      strokeDasharray={s.synthetic && s.color ? "6 4" : undefined}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      opacity={s.color || s.emphasis ? 1 : 0.85}
                      pointerEvents="none"
                    />
                  ))}

                {/* end dots and labels */}
                {endLabels.map(({ s, i, y }) => (
                  <g key={s.id} pointerEvents="none">
                    <circle cx={geo.x(i)} cy={y} r={4} fill={colourOf(s)} stroke="#fff" strokeWidth={2} />
                    <text x={geo.x(i) + 10} y={y} dy="0.32em" fontSize={12} fontWeight={600} fill="#16213b">
                      {s.label.length > 14 ? `${s.label.slice(0, 13)}…` : s.label}
                    </text>
                  </g>
                ))}

                {/* crosshair */}
                {tip && (
                  <g pointerEvents="none">
                    <line x1={tip.x} x2={tip.x} y1={M.top} y2={M.top + plotH} stroke="#16213b" strokeOpacity={0.35} strokeWidth={1} shapeRendering="crispEdges" />
                    {tip.rows
                      .filter((r) => r.s.kind === "line" && (r.s.color || r.s.emphasis))
                      .map((r) => (
                        <circle key={r.s.id} cx={tip.x} cy={geo.y(r.v)} r={4} fill={colourOf(r.s)} stroke="#fff" strokeWidth={2} />
                      ))}
                  </g>
                )}
              </svg>

              {tip && (
                <div
                  className="pointer-events-none absolute top-1 z-10 w-max min-w-[180px] max-w-[260px] rounded-[10px] bg-white/97 px-3 py-2.5 text-[12.5px] shadow-[0_14px_36px_-12px_rgb(10_20_48/0.35)] ring-1 ring-black/10 backdrop-blur"
                  style={tip.flip ? { right: width - tip.x + 12 } : { left: tip.x + 12 }}
                >
                  <p className="mb-1.5 text-[11.5px] font-semibold text-ink-faint tnum">{formatDate(days[hover!])}</p>
                  <ul className="space-y-1">
                    {tip.rows.slice(0, MAX_TIP_ROWS).map(({ s, v }) => (
                      <li key={s.id} className="flex items-center gap-2">
                        <LineKey color={colourOf(s)} dashed={s.synthetic && s.kind === "line"} bar={s.kind === "bar"} />
                        <span className="font-semibold text-ink tnum">{fmt(v)}</span>
                        <span className="truncate text-ink-faint">{s.label}</span>
                      </li>
                    ))}
                  </ul>
                  {tip.rows.length > MAX_TIP_ROWS && <p className="mt-1 text-[11.5px] text-ink-faint">yana {tip.rows.length - MAX_TIP_ROWS} ta · «Jadval»da hammasi</p>}
                  {tip.inBands.map((b) => (
                    <p key={b.label + b.start} className="mt-2 flex items-center gap-1.5 border-t border-rule pt-1.5 text-[11.5px] font-semibold text-ink-soft">
                      <i className="size-2 rounded-full" style={{ background: BAND[b.tone] }} aria-hidden />
                      {b.label}
                    </p>
                  ))}
                </div>
              )}
            </>
          )
        )}
      </div>
    </figure>
  );
}

function DataTable({ days, series, fmt }: { days: string[]; series: TimeSeries[]; fmt: (v: number) => string }) {
  const rows = days.map((d, i) => ({ d, i })).reverse();
  return (
    <div className="max-h-[360px] overflow-auto rounded-[var(--radius-ctl)] ring-1 ring-rule">
      <table className="w-full border-collapse text-[12.5px]">
        <thead className="sticky top-0 z-[1] bg-porcelain text-left text-ink-soft">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">
              Sana
            </th>
            {series.map((s) => (
              <th key={s.id} scope="col" className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                {s.label}
                {s.synthetic ? " *" : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ d, i }) => (
            <tr key={d} className="border-t border-rule/70">
              <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-medium text-ink-soft tnum">
                {formatDate(d)}
              </th>
              {series.map((s) => {
                const v = s.values[i];
                return (
                  <td key={s.id} className="px-3 py-1.5 text-right text-ink tnum">
                    {v === null || v === undefined ? <span className="text-ink-faint">—</span> : fmt(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {series.some((s) => s.synthetic) && <p className="border-t border-rule px-3 py-1.5 text-[11.5px] text-ink-faint">* sintetik maʼlumot</p>}
    </div>
  );
}
