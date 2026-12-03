/* The player: a day timeline with event markers and a playhead (click or drag to seek) and the transport row.
   Keys: Space play/pause, left/right one day, 1-5 speed, N next signal, P previous signal. */
import clsx from "clsx";
import { ChevronsRight, Pause, Play, SkipBack, SkipForward, StepBack, StepForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type Dispatch, type PointerEvent as ReactPointerEvent } from "react";
import { formatDate } from "../../lib/format";
import { BOUNDARY_LABEL } from "../../lib/history";
import { KIND_COLOR, KIND_LABEL, SIGNAL_BAND, shortDay } from "./kinds";
import { SPEEDS, type PlaybackAction, type PlaybackState } from "./playback";
import type { ReplayKind } from "../../lib/types";

export interface TimelineMarker {
  index: number;
  color: string;
  text: string;
  /** an alert marker is drawn solid and larger, a weaker event as a ring */
  alert?: boolean;
  kind?: ReplayKind;
}

export interface TimelineBand {
  from: number;
  to: number;
  label: string;
}

const PAD = 14;

export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el?.closest?.("input, textarea, select, [contenteditable=true], [role=dialog]");
}

/** Keyboard shortcuts of the player; ignored while the inspector types somewhere. */
export function usePlayerKeys(state: PlaybackState, dispatch: Dispatch<PlaybackAction>, eventDays: readonly number[], enabled = true) {
  const days = useRef(eventDays);
  days.current = eventDays;
  const speed = state.speed;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const k = e.key;
      if (k === " " || k === "Spacebar") {
        // Space is always play/pause, as in a video player: the focused button (a speed, the last one clicked)
        // must not take it too, or the two cancel out; leaving the focus stops its click on key-up
        const el = document.activeElement as HTMLElement | null;
        if (el && el !== document.body && el.closest("button, a, input, [role=slider]")) el.blur();
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        dispatch({ type: "toggle" });
      } else if (k === "ArrowLeft") dispatch({ type: "step", delta: -1 });
      else if (k === "ArrowRight") dispatch({ type: "step", delta: 1 });
      else if (k >= "1" && k <= String(SPEEDS.length)) dispatch({ type: "setSpeed", speed: SPEEDS[Number(k) - 1] });
      else if (k.toLowerCase() === "n") dispatch({ type: "nextEvent", events: days.current });
      else if (k.toLowerCase() === "p") dispatch({ type: "prevEvent", events: days.current });
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch, enabled, speed]);
}

export function Timeline({
  days,
  markers,
  bands = [],
  boundary = null,
  state,
  dispatch,
  keys = true,
  className,
}: {
  days: readonly string[];
  markers: readonly TimelineMarker[];
  bands?: readonly TimelineBand[];
  /** index of the first real day of a market with synthetic history */
  boundary?: number | null;
  state: PlaybackState;
  dispatch: Dispatch<PlaybackAction>;
  keys?: boolean;
  className?: string;
}) {
  const n = days.length;
  const last = Math.max(1, n - 1);
  const eventDays = useMemo(() => [...new Set(markers.map((m) => m.index))], [markers]);
  usePlayerKeys(state, dispatch, eventDays, keys);

  const track = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ index: number } | null>(null);
  const dragging = useRef(false);

  const indexAt = (clientX: number) => {
    const r = track.current?.getBoundingClientRect();
    if (!r || r.width === 0) return 0;
    return Math.min(last, Math.max(0, Math.round(((clientX - r.left) / r.width) * last)));
  };
  const onDown = (e: ReactPointerEvent) => {
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dispatch({ type: "seek", index: indexAt(e.clientX) });
  };
  const onMove = (e: ReactPointerEvent) => {
    const i = indexAt(e.clientX);
    setHover({ index: i });
    if (dragging.current) dispatch({ type: "seek", index: i });
  };
  const onUp = () => {
    dragging.current = false;
  };

  const slots = useMemo(() => {
    const seen = new Map<number, number>();
    return markers.map((m) => {
      const s = seen.get(m.index) ?? 0;
      seen.set(m.index, s + 1);
      return Math.min(s, 2);
    });
  }, [markers]);

  const tickEvery = Math.max(1, Math.ceil(n / 9));
  const pct = (i: number) => `${(i / last) * 100}%`;
  const dayIdx = Math.round(state.pos);
  const hoverMarkers = hover ? markers.filter((m) => m.index === hover.index) : [];
  const disabled = n < 2;

  return (
    <div className={clsx("rounded-[var(--radius-panel)] border border-rule bg-sheet p-4", className)}>
      {/* track */}
      <div
        className="relative h-[70px] cursor-pointer touch-none select-none"
        style={{ paddingLeft: PAD, paddingRight: PAD }}
        onPointerDown={disabled ? undefined : onDown}
        onPointerMove={disabled ? undefined : onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => setHover(null)}
        role="slider"
        aria-label="Kunlar liniyasi"
        aria-valuemin={0}
        aria-valuemax={Math.max(0, n - 1)}
        aria-valuenow={dayIdx}
        aria-valuetext={days[dayIdx] ? formatDate(days[dayIdx]) : undefined}
        tabIndex={0}
      >
        <div ref={track} className="relative h-full">
          {/* synthetic history | real data */}
          {boundary !== null && boundary > 0 && boundary < n && last > 0 && (
            <div className="pointer-events-none absolute inset-y-0 left-0" style={{ width: `${((boundary - 0.5) / last) * 100}%` }} aria-hidden>
              <div className="absolute inset-0 rounded-l-md bg-ink/[0.05]" />
              <div className="absolute inset-y-0 right-0 border-r border-dashed border-ink/50" />
              <span className="absolute right-1.5 top-0 whitespace-nowrap text-[10.5px] font-semibold leading-none text-ink-faint">{BOUNDARY_LABEL}</span>
            </div>
          )}
          {/* rail */}
          <div className="absolute inset-x-0 top-[34px] h-[3px] rounded-full bg-rule" />
          <div className="absolute left-0 top-[34px] h-[3px] rounded-full bg-ink/70" style={{ width: pct(Math.min(state.pos, last)) }} />

          {/* radar signals as thin bands under the rail */}
          {bands.map((b, k) => (
            <div
              key={k}
              title={b.label}
              className="absolute top-[41px] h-[4px] rounded-full"
              style={{ left: pct(b.from), width: `max(6px, ${((b.to - b.from) / last) * 100}%)`, background: SIGNAL_BAND, opacity: 0.55 }}
            />
          ))}

          {/* day ticks */}
          {days.map((d, i) => {
            const label = i % tickEvery === 0 || i === n - 1;
            return (
              <div key={d} className="absolute top-[46px] -translate-x-1/2" style={{ left: pct(i) }}>
                <div className={clsx("mx-auto w-px bg-rule-strong", label ? "h-2" : "h-1")} />
                {label && <div className="mt-0.5 text-[11px] leading-none text-ink-faint tnum">{shortDay(d)}</div>}
              </div>
            );
          })}

          {/* event markers */}
          {markers.map((m, k) => {
            const size = m.alert ? 12 : 9;
            return (
              <span
                key={k}
                aria-hidden
                className="absolute -translate-x-1/2 rounded-full"
                style={{
                  left: pct(m.index),
                  top: 28 - slots[k] * 11 - size / 2 + 3,
                  width: size,
                  height: size,
                  background: m.alert ? m.color : "#fff",
                  border: `2px solid ${m.color}`,
                  boxShadow: m.alert ? "0 0 0 2px #fff" : undefined,
                }}
              />
            );
          })}

          {/* playhead */}
          <div className="pointer-events-none absolute top-1 bottom-4 w-0.5 -translate-x-1/2 bg-ink" style={{ left: pct(Math.min(state.pos, last)) }}>
            <span className="absolute -top-1 left-1/2 size-3 -translate-x-1/2 rounded-full border-2 border-white bg-ink shadow" />
          </div>

          {/* hover tooltip */}
          {hover && days[hover.index] && (
            <div
              className="pointer-events-none absolute z-10 w-max max-w-[260px] -translate-x-1/2 rounded-[var(--radius-ctl)] bg-night px-2.5 py-1.5 text-[12px] leading-snug text-white shadow-lg"
              style={{ left: `clamp(70px, ${pct(hover.index)}, calc(100% - 70px))`, bottom: "calc(100% - 6px)" }}
            >
              <p className="font-semibold tnum">{formatDate(days[hover.index])}</p>
              {hoverMarkers.map((m, k) => (
                <p key={k} className="mt-0.5 flex gap-1.5">
                  <span className="mt-1 size-2 shrink-0 rounded-full" style={{ background: m.color }} aria-hidden />
                  <span>{m.text}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* transport */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1">
          <IconBtn label="Oldingi signal (P)" onClick={() => dispatch({ type: "prevEvent", events: eventDays })} disabled={disabled}>
            <SkipBack className="size-4" aria-hidden />
          </IconBtn>
          <IconBtn label="Bir kun orqaga (←)" onClick={() => dispatch({ type: "step", delta: -1 })} disabled={disabled}>
            <StepBack className="size-4" aria-hidden />
          </IconBtn>
          <button
            type="button"
            onClick={() => dispatch({ type: "toggle" })}
            disabled={disabled}
            aria-label={state.playing ? "Töxtatiş (probel)" : "Boşlaş (probel)"}
            title={state.playing ? "Töxtatiş (probel)" : "Boşlaş (probel)"}
            className="grid size-10 place-items-center rounded-full bg-cobalt text-white shadow-[inset_0_-1px_0_rgb(0_0_0/0.18)] hover:bg-cobalt-hover disabled:opacity-50"
          >
            {state.playing ? <Pause className="size-[18px]" aria-hidden /> : <Play className="size-[18px] translate-x-px" aria-hidden />}
          </button>
          <IconBtn label="Bir kun oldinga (→)" onClick={() => dispatch({ type: "step", delta: 1 })} disabled={disabled}>
            <StepForward className="size-4" aria-hidden />
          </IconBtn>
          <IconBtn label="Keyingi signal (N)" onClick={() => dispatch({ type: "nextEvent", events: eventDays })} disabled={disabled}>
            <SkipForward className="size-4" aria-hidden />
          </IconBtn>
        </div>

        <div className="inline-flex rounded-full border border-rule-strong bg-sheet p-0.5" role="group" aria-label="Tezlik">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={state.speed === s}
              onClick={() => dispatch({ type: "setSpeed", speed: s })}
              className={clsx(
                "rounded-full px-2.5 py-1 text-[12.5px] font-semibold tnum transition-colors",
                state.speed === s ? "bg-ink text-white" : "text-ink-soft hover:text-ink",
              )}
            >
              {s}x
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => dispatch({ type: "nextEvent", events: eventDays })}
          disabled={disabled || !eventDays.length}
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-ctl)] border border-rule-strong px-2.5 text-[13px] font-medium text-ink hover:bg-porcelain/60 disabled:opacity-50"
        >
          <ChevronsRight className="size-4" aria-hidden /> Keyingi signal
        </button>

        <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13px] text-ink-soft">
          <input type="checkbox" className="size-4 accent-[#1f3f8f]" checked={state.stopAtAlert} onChange={(e) => dispatch({ type: "setStopAtAlert", on: e.target.checked })} />
          Signalda töxtaş
        </label>

        <p className="ml-auto text-[13.5px] text-ink-soft tnum" aria-live="off">
          <span className="font-semibold text-ink">{days[dayIdx] ? formatDate(days[dayIdx]) : "—"}</span>
          {n > 0 && <span className="text-ink-faint"> · {dayIdx + 1} / {n} kun</span>}
        </p>
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid size-8 place-items-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** Timeline markers of a market's events; alert events are solid. */
export function eventMarkers(events: readonly { kind: ReplayKind; day: string; text: string; alert: boolean }[], days: readonly string[]): TimelineMarker[] {
  const at = new Map(days.map((d, i) => [d, i]));
  return events
    .filter((e) => at.has(e.day))
    .map((e) => ({ index: at.get(e.day)!, color: KIND_COLOR[e.kind], text: `${KIND_LABEL[e.kind]}: ${e.text}`, alert: e.alert, kind: e.kind }));
}
