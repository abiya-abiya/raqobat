/* One market as a recording: sellers' prices glide day by day, the timeline marks the events, and the tape
   stops at an alert. One frame is one trading day: the exchange publishes its lot table once a day. */
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import type { ReplayMarket } from "../../lib/types";
import { PeriodPicker } from "../radar/PeriodPicker";
import { EmptyState, ErrorNote, Spinner } from "../ui";
import { HarmCounter } from "../harm/HarmCounter";
import { AlertBanner } from "./AlertBanner";
import { IndexStrip } from "./IndexStrip";
import { KIND_LABEL, shortDay } from "./kinds";
import { ReplayLane } from "./ReplayLane";
import { Timeline, eventMarkers, type TimelineBand } from "./Timeline";
import { usePlayback, type Speed } from "./playback";
import { boundaryIndex, historyNote, partOf } from "../../lib/history";
import { ResumePrompt } from "./ResumePrompt";
import { SessionBadge } from "./SessionBadge";
import { periodParam, speedParam, useWatchSession } from "./session";

export const REPLAY_PERIODS = [
  { days: 7, label: "7 kun" },
  { days: 30, label: "30 kun" },
  { days: 90, label: "90 kun" },
];

/** `demo`: the synthetic archive recorded over a past period (nothing of it is in the database) */
export function MarketReplay({ code, kun, demo = false }: { code: string; kun?: string | null; demo?: boolean }) {
  const [params, setParams] = useSearchParams();
  // a resume link carries the sitting, its period and speed
  const sessionId = Number(params.get("sessiya")) || null;
  const [days, setDaysState] = useState(() => periodParam(params.get("davr"), REPLAY_PERIODS) ?? (demo ? 90 : 30));
  const setDays = (n: number) => {
    setDaysState(n);
    // another period is another sitting: the link loses the old one
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        ["sessiya", "davr", "kun", "tezlik"].forEach((k) => out.delete(k));
        return out;
      },
      { replace: true },
    );
  };
  const q = useQuery({
    queryKey: ["radar", demo ? "replay-demo" : "replay", code, days],
    queryFn: () => (demo ? api.radar.replayDemo(code, days) : api.radar.replay(code, days)),
    placeholderData: (p) => p,
    staleTime: 60_000,
  });
  const data = q.data;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-[22px] font-semibold leading-tight">Kuzatuv: {data?.market.title ?? code}</h2>
          <p className="mt-0.5 max-w-[70ch] text-[13.5px] text-ink-soft">
            Bozor kamera yozuvi kabi: bir kadr bir savdo kuni. Tez ötkazing, tasma signalda özi töxtaydi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {data?.synthetic && (
            <span className="rounded-full border border-amber/40 bg-amber-50 px-2.5 py-1 text-[12px] font-semibold text-amber">
              {demo ? "Demo arxiv: sintetik yozuv" : "Sintetik maʼlumot: namuna dunyo"}
            </span>
          )}
          <PeriodPicker value={days} options={REPLAY_PERIODS} onChange={setDays} label="Davr" className={q.isFetching ? "opacity-60" : undefined} />
        </div>
      </div>
      {sessionId === null && <ResumePrompt scope="market" code={code} demo={demo} />}
      <ErrorNote error={q.error} />
      {q.isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner className="size-6" />
        </div>
      )}
      {data && (data.frames.length < 2 ? (
        <div className="rounded-[var(--radius-panel)] border border-rule bg-sheet">
          <EmptyState title="Kuzatuv uçun kunlar yetarli emas">
            <p>Bu bozorda hali yetarli kunlar yöq: yiğuvçi har kuni yangi kun qöşadi.</p>
          </EmptyState>
        </div>
      ) : (
        <Player
          key={`${code}-${data.period_days}`}
          data={data}
          kun={kun ?? null}
          demo={demo}
          sessionId={sessionId}
          speed={speedParam(params.get("tezlik"))}
        />
      ))}
    </section>
  );
}

function Player({
  data,
  kun,
  demo,
  sessionId,
  speed,
}: {
  data: ReplayMarket;
  kun: string | null;
  demo: boolean;
  sessionId: number | null;
  speed: Speed | null;
}) {
  const [, setParams] = useSearchParams();
  const { frames, events } = data;
  const dayIndex = useMemo(() => new Map(data.days.map((d, i) => [d, i])), [data.days]);
  const alertDays = useMemo(() => [...new Set(events.filter((e) => e.alert && dayIndex.has(e.day)).map((e) => dayIndex.get(e.day)!))], [events, dayIndex]);
  const start = kun && dayIndex.has(kun) ? dayIndex.get(kun)! : 0;
  const { state, dispatch } = usePlayback(frames.length, alertDays, start);
  useEffect(() => {
    if (speed) dispatch({ type: "setSpeed", speed });
  }, [speed, dispatch]);
  const onCreated = useCallback(
    (id: number) =>
      setParams(
        (p) => {
          const out = new URLSearchParams(p);
          out.set("sessiya", String(id));
          out.set("davr", String(data.period_days));
          return out;
        },
        { replace: true },
      ),
    [setParams, data.period_days],
  );
  const watch = useWatchSession(
    { scope: "market", code: data.market.code, title: data.market.title, demo, periodDays: data.period_days, days: data.days, alertDays },
    state,
    sessionId,
    onCreated,
  );

  const names = useMemo(() => new Map(data.sellers.map((s) => [s.id, s.name])), [data.sellers]);
  const markers = useMemo(() => eventMarkers(events, data.days), [events, data.days]);
  const bands = useMemo<TimelineBand[]>(() => {
    const near = (iso: string) => {
      const t = Date.parse(iso);
      let best = 0;
      let gap = Infinity;
      data.days.forEach((d, i) => {
        const g = Math.abs(Date.parse(d) - t);
        if (g < gap) [best, gap] = [i, g];
      });
      return best;
    };
    return data.signals.map((s) => ({ from: near(s.start), to: near(s.end), label: `${s.kind_label}: ${formatDate(s.start)} – ${formatDate(s.end)}` }));
  }, [data.signals, data.days]);

  const day = Math.round(state.pos);
  // the link follows the paused day, so a reload opens where the tape is
  useEffect(() => {
    if (state.playing || watch.id === null || !data.days[day]) return;
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        out.set("kun", data.days[day]);
        return out;
      },
      { replace: true },
    );
  }, [state.playing, day, watch.id, data.days, setParams]);
  const today = useMemo(() => events.filter((e) => e.day === data.days[day]), [events, data.days, day]);

  // a toast when the tape stops by itself on an alert day
  const toasted = useRef<number | null>(null);
  useEffect(() => {
    const at = state.lastAlertStop;
    if (at === null || toasted.current === at) return;
    toasted.current = at;
    const first = events.find((e) => e.alert && e.day === data.days[at]);
    if (first) toast.warning(`${shortDay(first.day)} · ${KIND_LABEL[first.kind]}`, { description: first.text });
  }, [state.lastAlertStop, events, data.days]);
  useEffect(() => {
    if (state.lastAlertStop === null) toasted.current = null;
  }, [state.lastAlertStop]);

  return (
    <>
      {/* the alarm sits above the picture, the controls stay pinned to the bottom of the screen like a player */}
      <div className="-mb-1 flex justify-end">
        <SessionBadge id={watch.id} status={watch.status} />
      </div>
      <AlertBanner events={today} names={names} code={data.market.code} playing={state.playing} demo={demo} />
      {data.harm && data.harm.total > 0 && (
        <HarmCounter
          value={data.harm.cumulative[day] ?? 0}
          low={data.harm.low[day]}
          high={data.harm.high[day]}
          method={data.harm.method_label}
          assumptions={data.harm.assumptions}
        />
      )}
      {data.history && (
        <p className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-soft">
          <span className="rounded-full border border-rule-strong bg-porcelain px-2.5 py-0.5 font-semibold text-ink">
            {partOf(data.days[day], data.history) === "synthetic" ? "Şu kun: sintetik tarix" : "Şu kun: haqiqiy UZEX maʼlumoti"}
          </span>
          {historyNote(data.history)} Signal va zarar har bir qismda alohida hisoblanadi.
        </p>
      )}
      {frames[state.pos] && frames[state.pos].sellers.length === 0 && frames[state.pos].deal_price != null && (
        <p className="text-[12.5px] text-ink-soft">
          Bu kun birjada faqat bitimlar bor, lotlar körsatilmagan: sotuvçilar qatori böş, bozor narxi bitimlardan olingan.
        </p>
      )}
      <div className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-4">
        <ReplayLane data={data} pos={state.pos} events={events} />
        <div className="mt-3 border-t border-rule pt-3">
          <IndexStrip frames={frames} pos={state.pos} onSeek={(i) => dispatch({ type: "seek", index: i })} />
        </div>
      </div>
      <div className="sticky bottom-3 z-20 shadow-[0_12px_32px_-12px_rgb(15_23_42/0.35)]">
        <Timeline days={data.days} markers={markers} bands={bands} boundary={boundaryIndex(data.days, data.history?.real_from)} state={state} dispatch={dispatch} />
      </div>
    </>
  );
}
