/* Why each article was named for a pattern, or why none was: the article follows the facts (how many
   independent sellers, a share of 40% or more, exchange trading), not the pattern's name alone. */
import { Scale } from "lucide-react";

export interface LawReason {
  ref: string;
  why: string;
}

export const articleNo = (ref: string) => `${ref.split(":")[1] ?? ref}-modda`;

/** reasons kept in a radar signal's evidence, in the order of its articles */
export function signalReasons(refs: readonly string[], evidence: Record<string, unknown>): LawReason[] {
  const why = (evidence.law_why ?? {}) as Record<string, string>;
  return refs.map((ref) => ({ ref, why: why[ref] ?? "" }));
}

export function LawWhy({ laws, note, compact = false }: { laws: readonly LawReason[]; note?: string; compact?: boolean }) {
  if (!laws.length && !note) return null;
  if (!laws.length)
    return (
      <p className="flex items-start gap-1.5 text-[12.5px] leading-snug text-ink-faint">
        <Scale className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>Modda yöq: {note}</span>
      </p>
    );
  if (compact)
    return (
      <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft">
        <Scale className="size-3.5 shrink-0 text-ink-faint" aria-hidden />
        {laws.map((l) => (
          <span key={l.ref} title={l.why} className="rounded-full border border-rule px-2 py-0.5">
            {articleNo(l.ref)}
          </span>
        ))}
      </p>
    );
  return (
    <ul className="space-y-1 text-[12.5px] leading-snug text-ink-soft">
      {laws.map((l) => (
        <li key={l.ref} className="flex items-start gap-1.5">
          <Scale className="mt-0.5 size-3.5 shrink-0 text-ink-faint" aria-hidden />
          <span>
            <span className="font-semibold text-ink">{articleNo(l.ref)}</span>
            {l.why && `: ${l.why}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
