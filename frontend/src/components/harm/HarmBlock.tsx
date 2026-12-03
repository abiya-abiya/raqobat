/* "Taxminiy zarar": the estimated overpayment of a signal, always labelled as an estimate, with the method
   and its assumptions one click away. Used on the signal card and in the market report. */
import * as Popover from "@radix-ui/react-popover";
import clsx from "clsx";
import { Info } from "lucide-react";
import { formatRange, formatSom } from "../../lib/harm";
import type { Harm } from "../../lib/types";

const pct = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")}%`;

/** The popover: what the method is, the numbers it used and every assumption in plain words. */
export function HarmMethod({ method, assumptions, children }: { method: string; assumptions: string[]; children?: React.ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label="Taxmin usuli va farazlari"
          className="inline-flex size-5 items-center justify-center rounded-full text-ink-faint outline-none hover:text-cobalt focus-visible:ring-2 focus-visible:ring-cobalt/50"
        >
          <Info className="size-4" aria-hidden />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={16}
          className="z-50 w-[min(440px,calc(100vw-32px))] rounded-[var(--radius-panel)] border border-rule bg-sheet p-5 shadow-[var(--shadow-overlay)] data-[state=open]:animate-[pop_160ms_ease-out]"
        >
          <p className="text-[12.5px] font-semibold text-ink-faint">Usul</p>
          <h4 className="mt-0.5 text-[15px] font-semibold leading-snug">{method}</h4>
          {children}
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13px] leading-snug text-ink-soft">
            {assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] font-semibold text-carmine">Bu taxmin, isbot emas va jarima hisobi emas.</p>
          <Popover.Arrow className="fill-sheet" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** One short line for a list row: the figure and that it is an estimate. Nothing when there is no harm. */
export function HarmInline({ harm, className }: { harm: Harm | null | undefined; className?: string }) {
  if (!harm || harm.status !== "ok") return null;
  return (
    <p className={clsx("text-[12.5px] text-ink-soft", className)}>
      Taxminiy zarar: <span className="font-semibold text-ink tnum">{formatSom(harm.central)}</span> <span className="text-ink-faint">(taxmin, isbot emas)</span>
    </p>
  );
}

export function HarmBlock({ harm, className }: { harm: Harm | null | undefined; className?: string }) {
  if (!harm) return null;
  const ok = harm.status === "ok";
  return (
    <div className={clsx("rounded-[var(--radius-ctl)] border border-rule bg-porcelain/50 px-3.5 py-3", className)} data-testid="harm-block">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-[12.5px] font-semibold text-ink-soft">Taxminiy zarar</span>
        <span className="rounded-full border border-amber/40 bg-amber-50 px-2 py-0.5 text-[11.5px] font-semibold text-amber">taxmin, isbot emas</span>
        <HarmMethod method={harm.method_label} assumptions={harm.assumptions}>
          {ok && (
            <p className="mt-2 text-[13px] text-ink-soft tnum">
              {harm.days} savdo kuni, {Math.round(harm.volume).toLocaleString("ru-RU")} {harm.unit || "birlik"} sotilgan; taqqoslash davri {harm.baseline_days} kun.
              {harm.scope === "sellers" && ` Nomlangan sotuvçilar uluşi: ${Math.round(harm.share * 100)}%.`}
            </p>
          )}
        </HarmMethod>
      </div>
      {ok ? (
        <>
          <p className="mt-1 text-[22px] font-semibold leading-tight text-ink tnum">{formatSom(harm.central)}</p>
          <p className="mt-0.5 text-[12.5px] text-ink-soft tnum">
            oraliq {formatRange(harm.low, harm.high)} · narx kartelsiz narxdan {pct(harm.overcharge_pct)} yuqori
            {harm.unit ? ` (${formatSom(harm.overcharge_unit)} / ${harm.unit})` : ""}
          </p>
        </>
      ) : (
        <p className="mt-1 text-[13px] text-ink-soft">Hisoblanmadi: {harm.reason}</p>
      )}
    </div>
  );
}
