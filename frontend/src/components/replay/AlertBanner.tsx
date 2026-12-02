/* The banner under the player: when the tape stops on (or sits at) a day with an alert, it says what happened,
   who is involved and how accurate such a signal was on synthetic test worlds. It is a reason to look closer,
   never a finding. */
import { FolderSearch, TriangleAlert } from "lucide-react";
import { useStartCase } from "../tergov/useStartCase";
import { Button } from "../ui";
import { LawWhy } from "../radar/LawWhy";
import { accuracyText, caseStartFor } from "./alert";
import { KIND_COLOR, KIND_LABEL } from "./kinds";
import type { ReplayEvent } from "../../lib/types";
import { formatDate } from "../../lib/format";

export function AlertCard({
  event,
  names,
  code,
  compact = false,
  demo = false,
}: {
  event: ReplayEvent;
  names: ReadonlyMap<number, string>;
  code: string;
  compact?: boolean;
  demo?: boolean;
}) {
  const startCase = useStartCase();
  const color = KIND_COLOR[event.kind];
  const who = event.sellers.map((id) => names.get(id) ?? `#${id}`);
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2 rounded-[var(--radius-panel)] border bg-sheet p-4" style={{ borderColor: `${color}66`, boxShadow: `inset 4px 0 0 ${color}` }}>
      <TriangleAlert className="mt-0.5 size-5 shrink-0" style={{ color }} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-semibold uppercase tracking-wide" style={{ color }}>
          {KIND_LABEL[event.kind]} · <span className="tnum">{formatDate(event.day)}</span>
        </p>
        <p className="mt-0.5 text-[15px] font-medium leading-snug">{event.text}</p>
        {who.length > 0 && (
          <p className="mt-1 text-[13px] leading-snug text-ink-soft">
            {who.slice(0, compact ? 3 : 6).join(", ")}
            {who.length > (compact ? 3 : 6) ? ` va yana ${who.length - (compact ? 3 : 6)}` : ""}
          </p>
        )}
        <p className="mt-2 text-[13.5px] font-semibold text-ink">
          {accuracyText(event)}
          {event.accuracy !== null && event.accuracy_n > 0 && (
            <span className="ml-1.5 text-[12px] font-normal text-ink-faint">(sintetik sinovda şu küçdagi {event.accuracy_n} holatdan)</span>
          )}
        </p>
        <div className="mt-2">
          <LawWhy laws={event.laws ?? []} note={event.law_note} compact={compact} />
        </div>
        <p className="mt-1 text-[12px] text-ink-faint">Bu tekşiriş uçun asos, xulosa emas: bir xil narx tartibga solingan bölişi yoki tasodif bölişi mumkin.</p>
      </div>
      {demo ? (
        <span className="shrink-0 rounded-full border border-amber/40 bg-amber-50 px-2.5 py-1 text-[12px] font-semibold text-amber">Demo arxiv: tergov oçilmaydi</span>
      ) : (
      <Button
        size="sm"
        variant="primary"
        loading={startCase.pending}
        icon={<FolderSearch className="size-4" aria-hidden />}
        onClick={() => {
          const s = caseStartFor(event, code);
          startCase.start(s.kind, s.ref, s.with);
        }}
      >
        Tergov boşlaş
      </Button>
      )}
    </div>
  );
}

/** The slot under the player. It keeps its height so the page does not jump while the tape runs. */
export function AlertBanner({
  events,
  names,
  code,
  playing,
  demo = false,
}: {
  events: readonly ReplayEvent[];
  names: ReadonlyMap<number, string>;
  code: string;
  playing: boolean;
  demo?: boolean;
}) {
  const alerts = events.filter((e) => e.alert);
  if (!alerts.length || playing)
    return (
      <div className="grid min-h-[96px] place-items-center rounded-[var(--radius-panel)] border border-dashed border-rule-strong px-4 text-center text-[13.5px] text-ink-faint">
        {playing ? "Kuzatuv davom etmoqda: signal bölsa, tasma şu yerda töxtaydi." : "Bu kunda signal yöq. Keyingi signalga ötiş uçun N tugmasini bosing."}
      </div>
    );
  return (
    <div className="flex min-h-[96px] flex-col gap-2" role="status" aria-live="polite">
      {alerts.slice(0, 3).map((e) => (
        <AlertCard key={e.id} event={e} names={names} code={code} demo={demo} />
      ))}
    </div>
  );
}
