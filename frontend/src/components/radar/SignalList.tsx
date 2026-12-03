/* The market's signals beside its charts. Selecting one paints its sellers and window on the
   charts; the inspector confirms or rejects it here (T / R keys, J / K to move). */
import clsx from "clsx";
import { Check, FolderSearch, RotateCcw, Users, X } from "lucide-react";
import { formatDate } from "../../lib/format";
import { DECISION_LABEL } from "../../lib/labels";
import type { Decision, RadarSignal } from "../../lib/types";
import { SeverityBadge, Stamp } from "../review";
import { LawWhy, articleNo, signalReasons } from "./LawWhy";
import { Button } from "../ui";
import { HarmBlock, HarmInline } from "../harm/HarmBlock";

const RANK = { high: 0, medium: 1, low: 2 } as const;
const DONE = { pending: 0, confirmed: 1, rejected: 2 } as const;

/** Pending first, then by severity, then the newest window. */
export function sortSignals(list: RadarSignal[]): RadarSignal[] {
  return [...list].sort(
    (a, b) => DONE[a.decision] - DONE[b.decision] || RANK[a.severity] - RANK[b.severity] || b.end.localeCompare(a.end) || a.id - b.id,
  );
}

const articles = (s: RadarSignal) => (s.law_refs.length ? s.law_refs.map(articleNo).join(", ") : "Modda bağlanmagan");

export function SignalList({
  signals,
  selectedId,
  onSelect,
  onDecide,
  busyId,
  need,
  have,
  onInvestigate,
}: {
  signals: RadarSignal[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onDecide: (id: number, decision: Decision) => void;
  busyId: number | null;
  /** trading days the first screen needs, and how many this market has */
  need?: number;
  have?: number;
  /** open an investigation case starting from this signal */
  onInvestigate?: (id: number) => void;
}) {
  if (!signals.length) {
    const collecting = need !== undefined && have !== undefined && have < need;
    return (
      <div className="rounded-[var(--radius-panel)] border border-rule bg-sheet px-6 py-10 text-center">
        <p className="text-[15px] font-semibold text-ink">{collecting ? "Hali tekşirib bölmaydi" : "Bu bozorda signal yöq"}</p>
        <p className="mt-1 text-[13.5px] text-ink-soft">
          {collecting
            ? `Til biriktirişni körish uçun kamida ${need} savdo kuni kerak, hozir ${have} kun bor. Radar har kuni yiğib boradi.`
            : "Ekranlar narx, hajm va çakana narxda til biriktiriş belgisini topmadi."}
        </p>
      </div>
    );
  }
  const pending = signals.filter((s) => s.decision === "pending").length;
  return (
    <section aria-label="Signallar" className="rounded-[var(--radius-panel)] border border-rule bg-sheet">
      <header className="flex items-baseline justify-between gap-3 border-b border-rule px-5 py-3.5">
        <h2 className="text-[15px] font-semibold">Signallar</h2>
        <span className="text-[12.5px] text-ink-faint tnum">
          {pending ? `${pending} ta kutilmoqda` : "hammasi körib çiqilgan"} · T tasdiq, R rad, J/K keyingisi
        </span>
      </header>
      <ul className="divide-y divide-rule">
        {signals.map((s) => {
          const active = s.id === selectedId;
          const busy = busyId === s.id;
          return (
            <li key={s.id} id={`signal-${s.id}`} className={clsx("relative transition-colors", active ? "bg-cobalt/[0.04]" : "hover:bg-porcelain/50")}>
              {active && <span className="grad-tile absolute inset-y-0 left-0 w-1" aria-hidden />}
              <button
                type="button"
                onClick={() => onSelect(s.id)}
                aria-current={active || undefined}
                className="block w-full px-5 pb-3 pt-4 text-left outline-none focus-visible:bg-porcelain"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={s.severity} />
                  <span className="text-[14.5px] font-semibold text-ink">{s.kind_label}</span>
                  {s.synthetic && (
                    <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber" title="Sintetik maʼlumotdan çiqqan signal: sotuvçilar va söm taxmini haqiqiy emas">
                      sintetik
                    </span>
                  )}
                  {s.decision !== "pending" && (
                    <span className={clsx("ml-auto text-[12px] font-semibold", s.decision === "confirmed" ? "text-turquoise" : "text-slate")}>
                      {DECISION_LABEL[s.decision]}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[12.5px] text-ink-faint tnum">
                  {formatDate(s.start)} – {formatDate(s.end)} · {articles(s)}
                </p>
                {!active && <HarmInline harm={s.harm} className="mt-1" />}
                <p className={clsx("mt-2 text-[13.5px] leading-relaxed text-ink-soft", !active && "line-clamp-2")}>{s.explanation}</p>
                {active && (
                  <div className="mt-2">
                    <LawWhy laws={signalReasons(s.law_refs, s.evidence)} note={typeof s.evidence.law_note === "string" ? s.evidence.law_note : undefined} />
                  </div>
                )}
                {active && (
                  <p className="mt-2 flex items-start gap-1.5 text-[12.5px] text-ink-soft">
                    <Users className="mt-0.5 size-3.5 shrink-0 text-ink-faint" aria-hidden />
                    <span>
                      {s.sellers.map((x) => x.name).join(", ")}
                      {s.evidence.groups && Object.keys(s.evidence.groups).length > 0 && (
                        <span className="ml-1 font-semibold text-carmine">· aloqador şaxslar guruhi bor</span>
                      )}
                    </span>
                  </p>
                )}
              </button>
              {active && <HarmBlock harm={s.harm} className="mx-5 mb-3" />}
              {active && (
                <div className="flex flex-wrap items-center gap-2 px-5 pb-4">
                  {s.decision !== "confirmed" && (
                    <Button size="sm" variant="confirm" loading={busy} icon={<Check className="size-4" aria-hidden />} onClick={() => onDecide(s.id, "confirmed")}>
                      Tasdiqlaş
                    </Button>
                  )}
                  {s.decision !== "rejected" && (
                    <Button size="sm" variant="outline" disabled={busy} icon={<X className="size-4" aria-hidden />} onClick={() => onDecide(s.id, "rejected")}>
                      Rad etiş
                    </Button>
                  )}
                  {s.decision !== "pending" && (
                    <Button size="sm" variant="ghost" disabled={busy} icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => onDecide(s.id, "pending")}>
                      Bekor qiliş
                    </Button>
                  )}
                  {onInvestigate && (
                    <Button size="sm" variant="ghost" icon={<FolderSearch className="size-4" aria-hidden />} onClick={() => onInvestigate(s.id)}>
                      Tergov boşlaş
                    </Button>
                  )}
                  <div className="ml-auto">
                    <Stamp decision={s.decision} date={s.reviewed_at} />
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
