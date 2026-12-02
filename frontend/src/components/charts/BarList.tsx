/* Ranked horizontal bars, one series: the panel title names it, values sit at bar ends. */
import * as Tooltip from "@radix-ui/react-tooltip";
import { motion } from "motion/react";
import { percent } from "../../lib/format";

export function BarList({ rows, total, unit = "ta" }: { rows: { label: string; value: number }[]; total: number; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-[14px] text-ink-soft">Hali maʼlumot yöq.</p>;
  return (
    <ul className="flex flex-col gap-3.5">
      {rows.map((r) => (
        <Tooltip.Root key={r.label} delayDuration={80}>
          <Tooltip.Trigger asChild>
            <li className="group grid cursor-default grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5">
              <span className="truncate text-[14px] text-ink">{r.label}</span>
              <span className="text-[14px] font-semibold tnum">{r.value}</span>
              <div className="col-span-2 h-2.5 rounded-r-[4px] bg-porcelain">
                <motion.div
                  className="grad-tile h-full rounded-r-[4px] transition-[filter] duration-300 group-hover:brightness-125"
                  initial={{ width: 0 }}
                  whileInView={{ width: `${(r.value / max) * 100}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
            </li>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content side="top" sideOffset={4} className="z-50 rounded-[var(--radius-ctl)] bg-ink px-2.5 py-1.5 text-[12.5px] text-white">
              {r.label}: {r.value} {unit}, jamidan {percent(total ? r.value / total : 0)}
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      ))}
    </ul>
  );
}
