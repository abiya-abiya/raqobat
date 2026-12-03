/* Under the lane: the market index as a line and the offered volume as bars over the whole window, with the
   playhead. Click or drag to seek. */
import { useRef } from "react";
import { compact, extent, linear, runs } from "../charts/scale";
import { EMPHASIS, GRID, INK_FAINT, MUTED } from "../charts/palette";
import type { ReplayFrame } from "../../lib/types";
import { useWidth } from "./hooks";
import { shortDay } from "./kinds";

const H = 112;
const LINE_H = 66;

export function IndexStrip({ frames, pos, onSeek }: { frames: readonly ReplayFrame[]; pos: number; onSeek: (i: number) => void }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const drag = useRef(false);
  const n = frames.length;
  if (n < 2) return null;

  const padL = 68; // room for "11,65 mln" right-aligned at padL - 8
  const padR = 14;
  const x = linear([0, n - 1], [padL, width - padR]);
  const idx = frames.map((f) => f.index);
  const range = extent([idx]);
  const y = range ? linear(range, [LINE_H - 6, 10]) : () => 0;
  const vols = frames.map((f) => f.volume ?? 0);
  const vMax = Math.max(1, ...vols);
  const barW = Math.max(2, Math.min(18, ((width - padL - padR) / n) * 0.62));
  const at = (cx: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    return Math.min(n - 1, Math.max(0, Math.round(((cx - r.left - padL) / (width - padL - padR)) * (n - 1))));
  };

  return (
    <div ref={ref}>
      <svg
        width={width}
        height={H}
        className="block cursor-pointer touch-none select-none"
        role="img"
        aria-label="Bozor indeksi va hajm"
        onPointerDown={(e) => {
          drag.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          onSeek(at(e.clientX, e.currentTarget));
        }}
        onPointerMove={(e) => drag.current && onSeek(at(e.clientX, e.currentTarget))}
        onPointerUp={() => (drag.current = false)}
        onPointerCancel={() => (drag.current = false)}
      >
        <text x={0} y={(14 + LINE_H) / 2 + 4} fontSize={11} fill={INK_FAINT}>
          indeks
        </text>
        {range && (
          <>
            <text x={padL - 8} y={14} textAnchor="end" fontSize={11} fill={INK_FAINT} className="tnum">
              {compact(range[1])}
            </text>
            <text x={padL - 8} y={LINE_H} textAnchor="end" fontSize={11} fill={INK_FAINT} className="tnum">
              {compact(range[0])}
            </text>
          </>
        )}
        <line x1={padL} x2={width - padR} y1={LINE_H + 4} y2={LINE_H + 4} stroke={GRID} />
        {runs(idx).map(([a, b], k) => (
          <polyline
            key={k}
            fill="none"
            stroke={EMPHASIS}
            strokeWidth={2}
            strokeLinejoin="round"
            points={idx
              .slice(a, b + 1)
              .map((v, j) => `${x(a + j)},${y(v as number)}`)
              .join(" ")}
          />
        ))}
        {vols.map((v, i) => {
          const h = (v / vMax) * (H - LINE_H - 24);
          return <rect key={i} x={x(i) - barW / 2} y={H - 16 - h} width={barW} height={h} rx={1.5} fill={MUTED} fillOpacity={0.8} />;
        })}
        <text x={0} y={H - 20} fontSize={11} fill={INK_FAINT}>
          hajm
        </text>
        <text x={padL} y={H - 3} fontSize={11} fill={INK_FAINT} className="tnum">
          {shortDay(frames[0].day)}
        </text>
        <text x={width - padR} y={H - 3} textAnchor="end" fontSize={11} fill={INK_FAINT} className="tnum">
          {shortDay(frames[n - 1].day)}
        </text>
        <line x1={x(pos)} x2={x(pos)} y1={4} y2={H - 14} stroke={EMPHASIS} strokeWidth={1.5} />
        <circle cx={x(pos)} cy={4} r={3.5} fill={EMPHASIS} />
      </svg>
    </div>
  );
}
