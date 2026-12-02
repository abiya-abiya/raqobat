/* A window in trading days. Switching it re-reads the local database, never the exchange. */
import clsx from "clsx";

export function PeriodPicker({
  value,
  options,
  onChange,
  label = "Davr",
  className,
}: {
  value: number;
  options: { days: number; label: string }[];
  onChange: (days: number) => void;
  label?: string;
  className?: string;
}) {
  return (
    <div className={clsx("flex flex-wrap items-center gap-2", className)} role="group" aria-label={label}>
      <span className="text-[12.5px] font-medium text-ink-faint">{label}</span>
      <div className="inline-flex rounded-full border border-rule-strong bg-sheet p-0.5">
        {options.map((o) => (
          <button
            key={o.days}
            type="button"
            aria-pressed={o.days === value}
            onClick={() => onChange(o.days)}
            className={clsx(
              "rounded-full px-2.5 py-1 text-[12.5px] font-semibold tnum transition-colors",
              o.days === value ? "bg-ink text-white" : "text-ink-soft hover:text-ink",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export const MARKET_PERIODS = [
  { days: 30, label: "30 kun" },
  { days: 60, label: "60 kun" },
  { days: 120, label: "120 kun" },
  { days: 250, label: "1 yil" },
];

export const CARTEL_PERIODS = [
  { days: 7, label: "7 kun" },
  { days: 30, label: "30 kun" },
  { days: 90, label: "90 kun" },
];
