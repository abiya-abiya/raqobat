/* "Kuzatuv tarixi": every sitting in front of the replay, newest first. Each shows what was watched, how far
   the tape got and which alert days it stopped at; "Davom ettiriş" opens the same page on the same day, period
   and speed. A note keeps what the inspector made of it. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Archive, History, LayoutGrid, LineChart, Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { RadarHeader } from "../components/radar/RadarHeader";
import { resumeUrl } from "../components/replay/session";
import { Button, EmptyState, ErrorNote, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { formatDate, formatDateTime } from "../lib/format";
import type { WatchSession } from "../lib/types";

type Filter = "all" | "real" | "demo";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Hammasi" },
  { key: "real", label: "Haqiqiy" },
  { key: "demo", label: "Demo arxiv" },
];

export function WatchHistoryPage() {
  const q = useQuery({ queryKey: ["radar", "sessions"], queryFn: api.radar.sessions });
  const [filter, setFilter] = useState<Filter>("all");
  const shown = (q.data ?? []).filter((s) => filter === "all" || s.demo === (filter === "demo"));

  return (
    <>
      <RadarHeader
        back={{ to: "/radar/kuzatuv", label: "Kuzatuv devori" }}
        title="Kuzatuv tarixi"
        lead="Har bir kuzatuv öz-özidan saqlanadi: qaysi bozor, qaysi davr, tasma qaysi kunda töxtagani. Istalganini şu kundan davom ettiring."
        actions={
          <div role="radiogroup" aria-label="Saralaş" className="inline-flex rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet p-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="radio"
                aria-checked={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={clsx(
                  "h-7 rounded-[calc(var(--radius-ctl)-2px)] px-3 text-[13px] font-semibold transition-colors",
                  filter === f.key ? "bg-ink text-sheet" : "text-ink-soft hover:text-ink",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        }
      />
      {q.isPending ? (
        <Spinner className="size-6" />
      ) : q.isError ? (
        <ErrorNote error={q.error} />
      ) : shown.length === 0 ? (
        <section className="rounded-[var(--radius-panel)] border border-rule bg-sheet">
          <EmptyState
            icon={<History className="size-7" aria-hidden />}
            title={q.data.length ? "Bu saralaşda kuzatuv yöq" : "Hali kuzatuv yöq"}
            action={
              <Link to="/radar/kuzatuv">
                <Button variant="primary">Kuzatuv devorini oçiş</Button>
              </Link>
            }
          >
            Devorda yoki bozor kuzatuvida tasmani boşlasangiz, kuzatuv şu yerga yoziladi va keyin töxtagan kunidan davom etadi.
          </EmptyState>
        </section>
      ) : (
        <ul className="grid gap-3">
          {shown.map((s) => (
            <SessionRow key={s.id} s={s} />
          ))}
        </ul>
      )}
    </>
  );
}

function SessionRow({ s }: { s: WatchSession }) {
  const qc = useQueryClient();
  const [note, setNote] = useState(s.note);
  const [confirm, setConfirm] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["radar", "sessions"] });
  const saveNote = useMutation({
    mutationFn: (text: string) => api.radar.patchSession(s.id, { note: text }),
    onSuccess: refresh,
    onError: () => toast.error("Izoh saqlanmadi"),
  });
  const remove = useMutation({
    mutationFn: () => api.radar.deleteSession(s.id),
    onSuccess: () => {
      toast.success(`Kuzatuv #${s.id} öçirildi`);
      void refresh();
    },
    onError: () => toast.error("Öçirib bölmadi"),
  });

  const total = Math.max(1, s.total_days);
  const done = s.total_days > 1 && s.furthest_index >= s.total_days - 1;
  const seen = s.alert_days.filter((d) => s.stopped_days.includes(d) || (s.day !== null && d <= s.day)).length;
  const Icon = s.scope === "wall" ? LayoutGrid : LineChart;

  return (
    <li className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <Icon className="mt-1 size-5 shrink-0 text-ink-faint" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold text-ink-faint tnum">#{s.id}</span>
            <span className="truncate text-[15.5px] font-semibold">{s.title}</span>
            <span className="rounded-full border border-rule px-2 py-0.5 text-[11.5px] text-ink-soft">{s.scope === "wall" ? "Devor" : "Bozor"}</span>
            {s.demo && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber/40 bg-amber-50 px-2 py-0.5 text-[11.5px] font-semibold text-amber">
                <Archive className="size-3" aria-hidden /> demo
              </span>
            )}
            {done && <span className="rounded-full bg-turquoise/10 px-2 py-0.5 text-[11.5px] font-semibold text-turquoise">oxirigaça körildi</span>}
          </div>
          <p className="mt-1 text-[13px] text-ink-soft tnum">
            {s.period_days} kunlik yozuv · töxtagan kun {s.day ? formatDate(s.day) : "—"} ({s.day_index + 1}/{s.total_days}) · {s.speed}x ·
            yangilandi {formatDateTime(s.updated_at)}
          </p>
          <Progress s={s} total={total} />
          <p className="mt-1.5 text-[12.5px] text-ink-faint tnum">
            {s.alert_days.length ? `Signal kunlari: ${seen}/${s.alert_days.length} körildi` : "Bu davrda signal kuni yöq"}
            {s.stopped_days.length > 0 && ` · tasma ${s.stopped_days.length} marta signalda töxtadi`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to={resumeUrl(s)}>
            <Button size="sm" variant="primary" icon={<Play className="size-4" aria-hidden />}>
              {done ? "Qayta köriş" : "Davom ettiriş"}
            </Button>
          </Link>
          <Button
            size="sm"
            variant={confirm ? "danger" : "ghost"}
            loading={remove.isPending}
            icon={<Trash2 className="size-4" aria-hidden />}
            onClick={() => (confirm ? remove.mutate() : setConfirm(true))}
            onBlur={() => setConfirm(false)}
            aria-label={confirm ? "Rostdan öçirilsinmi? Yana bir bosing" : "Kuzatuvni öçiriş"}
          >
            {confirm ? "Öçirilsinmi?" : ""}
          </Button>
        </div>
      </div>
      <label className="mt-3 block">
        <span className="sr-only">Izoh</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== s.note && saveNote.mutate(note)}
          rows={note ? 2 : 1}
          placeholder="Izoh: nima körildi, nimani tekşiriş kerak…"
          className="w-full resize-y rounded-[var(--radius-ctl)] border border-rule bg-porcelain/40 px-3 py-2 text-[13.5px] leading-snug placeholder:text-ink-faint focus:border-ink-faint focus:outline-none"
        />
      </label>
    </li>
  );
}

/** Where a day lies on the tape, 0..1: trading days run close to evenly over the calendar. */
export function tapeFraction(day: string, first: string | null, last: string | null): number | null {
  if (!first || !last) return null;
  const a = Date.parse(first);
  const b = Date.parse(last);
  const t = Date.parse(day);
  if ([a, b, t].some(Number.isNaN) || b <= a) return null;
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
}

/** How far the tape got (light), where it stands now (dark) and the alert days on it (ticks, solid once stopped at). */
function Progress({ s, total }: { s: WatchSession; total: number }) {
  const pct = (f: number) => `${f * 100}%`;
  const byIndex = (i: number) => (total > 1 ? i / (total - 1) : 0);
  return (
    <div className="relative mt-2.5 h-2 rounded-full bg-rule/60" aria-label={`${s.day_index + 1}-kun, ${total} kundan`}>
      <div className="absolute inset-y-0 left-0 rounded-full bg-cobalt/30" style={{ width: pct(byIndex(s.furthest_index)) }} />
      <div className="absolute inset-y-0 left-0 rounded-full bg-cobalt" style={{ width: pct(byIndex(s.day_index)) }} />
      {s.alert_days.map((d) => {
        const f = tapeFraction(d, s.first_day, s.last_day);
        if (f === null) return null;
        const seen = s.stopped_days.includes(d);
        return (
          <span
            key={d}
            title={`${formatDate(d)}${seen ? ": tasma şu yerda töxtagan" : ""}`}
            className={clsx("absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-full ring-2 ring-sheet", seen ? "bg-carmine" : "bg-carmine/40")}
            style={{ left: pct(f) }}
          />
        );
      })}
    </div>
  );
}
