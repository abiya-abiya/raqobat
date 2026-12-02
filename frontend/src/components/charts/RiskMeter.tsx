/* Market risk 0..1 as a short meter. The fill carries severity in the review desk's tones; the track
   is a lighter step of the same tone, and the number and level are printed, so colour never works alone. */
import clsx from "clsx";
import { SEVERITY_LABEL, SEVERITY_TONE } from "../../lib/labels";
import type { Severity } from "../../lib/types";

export function riskLevel(value: number): Severity {
  return value >= 0.75 ? "high" : value >= 0.5 ? "medium" : "low";
}

export function RiskMeter({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(1, value || 0));
  const level = riskLevel(v);
  const tone = SEVERITY_TONE[level];
  const pct = Math.round(v * 100);
  return (
    <span
      className={clsx("inline-flex items-center gap-2", className)}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={`Xavf: ${pct}%, ${SEVERITY_LABEL[level].toLowerCase()}`}
    >
      <span className={clsx("relative h-1.5 w-16 overflow-hidden rounded-full", v ? tone.bg : "bg-porcelain")} aria-hidden>
        <span className={clsx("absolute inset-y-0 left-0 rounded-full", tone.bar)} style={{ width: `${Math.max(v ? 6 : 0, pct)}%` }} />
      </span>
      <span className={clsx("w-9 text-right text-[13px] font-semibold tnum", v ? "text-ink" : "text-ink-faint")}>{pct}%</span>
    </span>
  );
}
