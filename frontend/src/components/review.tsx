import * as Popover from "@radix-ui/react-popover";
import clsx from "clsx";
import { ExternalLink, Scale } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { DECISION_LABEL, SEVERITY_LABEL, SEVERITY_TONE } from "../lib/labels";
import { formatDate } from "../lib/format";
import type { Decision, Law, Severity } from "../lib/types";

export function SeverityBadge({ severity, className }: { severity: Severity | null; className?: string }) {
  if (!severity) return null;
  const tone = SEVERITY_TONE[severity];
  return (
    <span
      className={clsx(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-semibold",
        tone.bg,
        tone.text,
        className,
      )}
    >
      <span className={clsx("size-1.5 rounded-full", tone.bar)} aria-hidden />
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

/** A law reference that opens the article text. */
export function LawCitation({ law }: { law: Law }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="group inline-flex max-w-full items-start gap-1.5 rounded-[4px] text-left text-[13.5px] text-cobalt underline decoration-cobalt/30 underline-offset-[3px] hover:decoration-cobalt"
        >
          <Scale className="mt-[3px] size-3.5 shrink-0" aria-hidden />
          <span>{law.label}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={16}
          className="z-50 w-[min(460px,calc(100vw-32px))] rounded-[var(--radius-panel)] border border-rule bg-sheet p-5 shadow-[var(--shadow-overlay)] data-[state=open]:animate-[pop_160ms_ease-out]"
        >
          <p className="text-[12.5px] text-ink-faint">{law.act || law.law_title}</p>
          <h4 className="mt-1 text-[15px] font-semibold leading-snug">
            {law.article}-modda. {law.title}
          </h4>
          <div className="scroll-thin mt-3 max-h-64 overflow-y-auto pr-2 font-serif text-[14px] leading-[1.65] text-ink whitespace-pre-line">
            {law.excerpt || "Modda matni topilmadi."}
            {law.excerpt && law.excerpt.length >= 800 && " …"}
          </div>
          {law.source && (
            <a
              href={law.source}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-cobalt hover:underline"
            >
              Töliq matn lex.uz da
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
          <Popover.Arrow className="fill-sheet" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The inspector's decision, shown as an ink stamp. The one animated moment of the app. */
export function Stamp({ decision, date }: { decision: Decision; date?: string | null }) {
  const reduce = useReducedMotion();
  const confirmed = decision === "confirmed";
  return (
    <AnimatePresence>
      {decision !== "pending" && (
        <motion.div
          key={decision}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.9, rotate: -14 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, rotate: -7 }}
          exit={{ opacity: 0 }}
          transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 520, damping: 22, mass: 0.7 }}
          className={clsx(
            "pointer-events-none flex flex-col items-center rounded-[8px] border-[2.5px] px-3 py-1 leading-none",
            confirmed ? "border-turquoise text-turquoise" : "border-slate text-slate",
          )}
          style={{ mixBlendMode: "multiply" }}
          aria-label={DECISION_LABEL[decision]}
        >
          <span className="text-[15px] font-bold tracking-[0.02em]">{DECISION_LABEL[decision]}</span>
          {date && <span className="mt-1 text-[10.5px] font-medium opacity-80">{formatDate(date)}</span>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
