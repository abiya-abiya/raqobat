/* A 30-day trend in a table cell. Decorative: the row prints the change as a number beside it. */
import { linear, runs } from "./scale";

const TONE = { up: "#b8302b", down: "#0b7f7a", flat: "#8a94a8" } as const;

export function Sparkline({
  values,
  tone = "flat",
  width = 96,
  height = 28,
}: {
  values: (number | null)[];
  tone?: keyof typeof TONE;
  width?: number;
  height?: number;
}) {
  const defined = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (defined.length < 2) return <span className="inline-block text-[12px] text-ink-faint" style={{ width }}>—</span>;
  const pad = 4;
  const x = linear([0, values.length - 1], [pad, width - pad]);
  const lo = Math.min(...defined);
  const hi = Math.max(...defined);
  const y = linear([lo, hi], [height - pad, pad]);
  const color = TONE[tone];
  const paths = runs(values).map(([a, b]) =>
    values
      .slice(a, b + 1)
      .map((v, k) => `${k ? "L" : "M"}${x(a + k).toFixed(1)},${y(v as number).toFixed(1)}`)
      .join(""),
  );
  const lastIndex = values.length - 1 - [...values].reverse().findIndex((v) => v !== null);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="block overflow-visible">
      {paths.map((d) => (
        <path key={d} d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      <circle cx={x(lastIndex)} cy={y(values[lastIndex] as number)} r={2.75} fill={color} stroke="#fff" strokeWidth={1.5} />
    </svg>
  );
}
