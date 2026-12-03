/* The running so'm counter of the replay: grows day by day while the tape plays through an alert run.
   It follows `value` (the estimate so far on the shown day) with a short ease-out, or jumps when the visitor
   asks the system for less motion. Always labelled an estimate; the popover shows the method and the range. */
import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { formatRange, formatSom, tween, tweenMs } from "../../lib/harm";
import { useReducedMotion } from "../replay/hooks";
import { HarmMethod } from "./HarmBlock";

/** The value shown now: eases toward `target`, restarting from what is on screen when the target moves. */
export function useCountTo(target: number, reduced: boolean): number {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    if (reduced || current.current === target) {
      current.current = target;
      setShown(target);
      return;
    }
    const from = current.current;
    const ms = tweenMs(from, target);
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = (now - t0) / ms;
      current.current = tween(from, target, p);
      setShown(current.current);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);
  return shown;
}

export function HarmCounter({
  value,
  low,
  high,
  method,
  assumptions,
  label = "Taxminiy zarar",
  size = "md",
  className,
}: {
  value: number;
  low?: number;
  high?: number;
  method: string;
  assumptions: string[];
  label?: string;
  size?: "md" | "lg";
  className?: string;
}) {
  const reduced = useReducedMotion();
  const shown = useCountTo(value, reduced);
  return (
    <div
      className={clsx("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-panel)] border border-rule bg-sheet px-4 py-2.5", className)}
      data-testid="harm-counter"
    >
      <span className="text-[12.5px] font-semibold text-ink-soft">{label}</span>
      <span className="rounded-full border border-amber/40 bg-amber-50 px-2 py-0.5 text-[11.5px] font-semibold text-amber">taxmin, isbot emas</span>
      <HarmMethod method={method} assumptions={assumptions} />
      <span className={clsx("ml-auto font-semibold leading-none text-carmine tnum", size === "lg" ? "text-[30px]" : "text-[22px]")} aria-hidden>
        {formatSom(shown)}
      </span>
      <span className="sr-only">
        {label}: {formatSom(value)}, taxmin, isbot emas
      </span>
      {low !== undefined && high !== undefined && value > 0 && (
        <span className="basis-full text-right text-[12px] text-ink-faint tnum">oraliq {formatRange(low, high)}</span>
      )}
    </div>
  );
}
