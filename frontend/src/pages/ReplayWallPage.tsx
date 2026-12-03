/* "Kuzatuv devori": every market as a tile under one shared player. The playhead runs over all markets at once,
   a tile glows on a day when its heat reaches the alert level, and the feed on the side lists the alerts with
   their accuracy in testing. A click opens that market's own replay on that day. */
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Archive, History, Radio } from "lucide-react";
import { PeriodPicker } from "../components/radar/PeriodPicker";
import { RadarHeader } from "../components/radar/RadarHeader";
import { REPLAY_PERIODS } from "../components/replay/MarketReplay";
import { Timeline, type TimelineMarker } from "../components/replay/Timeline";
import { accuracyText } from "../components/replay/alert";
import { ANY_COLOR, KIND_COLOR, KIND_LABEL, shortDay } from "../components/replay/kinds";
import { usePlayback } from "../components/replay/playback";
import { ResumePrompt } from "../components/replay/ResumePrompt";
import { SessionBadge } from "../components/replay/SessionBadge";
import { periodParam, speedParam, useWatchSession } from "../components/replay/session";
import { HarmCounter } from "../components/harm/HarmCounter";
import { EmptyState, ErrorNote, Spinner } from "../components/ui";
import { signedPct } from "../components/charts/scale";
import { api } from "../lib/api";
import { formatDate } from "../lib/format";
import type { ReplayWall, ReplayWallEvent, ReplayWallMarket } from "../lib/types";

/** a tile glows from this heat up (the same level as an alert event) */
const ALERT_HEAT = 0.6;

export function ReplayWallPage() {
  const [params, setParams] = useSearchParams();
  // ?demo=1: a synthetic archive recorded over a past period, kept apart from the real database
  const demo = params.get("demo") === "1";
  const [days, setDaysState] = useState(() => periodParam(params.get("davr"), REPLAY_PERIODS) ?? (demo ? 90 : 30));
  // another period is another sitting: the link keeps only the archive switch
  const setDays = (n: number) => {
    setDaysState(n);
    setParams(demo ? { demo: "1" } : {}, { replace: true });
  };
  const q = useQuery({
    queryKey: ["radar", demo ? "replay-demo-wall" : "replay-wall", days],
    queryFn: () => (demo ? api.radar.replayDemoWall(days) : api.radar.replayWall(days)),
    placeholderData: (p) => p,
    staleTime: 60_000,
  });
  const data = q.data;
  const toggleDemo = () => {
    setDaysState(demo ? 30 : 90);
    setParams(demo ? {} : { demo: "1" });
  };

  return (
    <>
      <RadarHeader
        back={{ to: "/radar", label: "Bozor radari" }}
        title="Kuzatuv devori"
        lead="Barça bozorlar bir lentada: bir kadr bir savdo kuni. Tez ötkazing, signal çiqqan bozor yoruğ bölib qoladi, tasma özi töxtaydi."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/radar/kuzatuv/tarix"
              className="inline-flex h-8 items-center gap-2 rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-3 text-[13.5px] font-semibold text-ink hover:border-ink-faint"
            >
              <History className="size-4" aria-hidden /> Tarix
            </Link>
            <button
              type="button"
              onClick={toggleDemo}
              className={clsx(
                "inline-flex h-8 items-center gap-2 rounded-[var(--radius-ctl)] border px-3 text-[13.5px] font-semibold transition-colors",
                demo ? "border-rule-strong bg-sheet text-ink hover:border-ink-faint" : "border-amber/50 bg-amber-50 text-amber hover:brightness-95",
              )}
            >
              {demo ? <Radio className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
              {demo ? "Haqiqiy maʼlumotga qaytiş" : "Demo arxivni oçiş"}
            </button>
            <PeriodPicker value={days} options={REPLAY_PERIODS} onChange={setDays} label="Davr" className={q.isFetching ? "opacity-60" : undefined} />
          </div>
        }
      />
      {demo && data?.demo && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-panel)] border border-amber/40 bg-amber-50/70 px-4 py-2.5 text-[13.5px] text-ink">
          <Archive className="size-4 text-amber" aria-hidden />
          <span className="font-semibold">Demo arxiv: {formatDate(data.demo.period[0])} – {formatDate(data.demo.period[1])} yozuvi.</span>
          <span className="text-ink-soft">
            Sintetik bozor dunyosi, sotuvçilar «Namuna …». Bazaga yozilmaydi, haqiqiy bozorlarga aralaşmaydi; ayrim bozorlarga kelişuv ataylab qöşilgan.
          </span>
        </div>
      )}
      {!params.get("sessiya") && (
        <div className="mb-4">
          <ResumePrompt scope="wall" demo={demo} />
        </div>
      )}
      <ErrorNote error={q.error} />
      {q.isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner className="size-6" />
        </div>
      )}
      {data &&
        (data.days.length < 2 || !data.markets.length ? (
          <div className="rounded-[var(--radius-panel)] border border-rule bg-sheet">
            <EmptyState title="Devor uçun kunlar yetarli emas">
              <p>Hali yetarli kunlar yöq: yiğuvçi har kuni yangi kun qöşadi.</p>
            </EmptyState>
          </div>
        ) : (
          <Wall
            key={`${demo}-${data.period_days}`}
            data={data}
            demo={demo}
            sessionId={Number(params.get("sessiya")) || null}
            kun={params.get("kun")}
            speed={speedParam(params.get("tezlik"))}
          />
        ))}
    </>
  );
}

function Wall({
  data,
  demo,
  sessionId,
  kun,
  speed,
}: {
  data: ReplayWall;
  demo: boolean;
  sessionId: number | null;
  kun: string | null;
  speed: ReturnType<typeof speedParam>;
}) {
  const navigate = useNavigate();
  const [, setParams] = useSearchParams();
  const n = data.days.length;
  const dayIndex = useMemo(() => new Map(data.days.map((d, i) => [d, i])), [data.days]);

  // alert days: any market with heat at the alert level, or an alert event
  const byDay = useMemo(() => {
    const m = new Map<number, ReplayWallEvent[]>();
    for (const e of data.events) {
      const i = dayIndex.get(e.day);
      if (i !== undefined) m.set(i, [...(m.get(i) ?? []), e]);
    }
    return m;
  }, [data.events, dayIndex]);
  const alertDays = useMemo(() => {
    const s = new Set(byDay.keys());
    data.markets.forEach((m) => m.heat.forEach((h, i) => h >= ALERT_HEAT && s.add(i)));
    return [...s].sort((a, b) => a - b);
  }, [byDay, data.markets]);

  const { state, dispatch } = usePlayback(n, alertDays, kun && dayIndex.has(kun) ? dayIndex.get(kun)! : 0);
  const day = Math.round(state.pos);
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
    { scope: "wall", code: "", title: demo ? "Kuzatuv devori · demo arxiv" : "Kuzatuv devori", demo, periodDays: data.period_days, days: data.days, alertDays },
    state,
    sessionId,
    onCreated,
  );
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

  const markers = useMemo<TimelineMarker[]>(
    () =>
      alertDays.map((i) => {
        const hot = data.markets.filter((m) => (m.heat[i] ?? 0) >= ALERT_HEAT).map((m) => m.title);
        return { index: i, color: ANY_COLOR, alert: true, text: `${hot.length} ta bozorda signal: ${hot.slice(0, 3).join(", ")}${hot.length > 3 ? "…" : ""}` };
      }),
    [alertDays, data.markets],
  );

  // a toast when the tape stops by itself
  const toasted = useRef<number | null>(null);
  useEffect(() => {
    const at = state.lastAlertStop;
    if (at === null) {
      toasted.current = null;
      return;
    }
    if (toasted.current === at) return;
    toasted.current = at;
    const hot = data.markets.filter((m) => (m.heat[at] ?? 0) >= ALERT_HEAT).length;
    toast.warning(`${shortDay(data.days[at])} · ${hot} ta bozorda signal`, { description: "Yoruğ bozorni bosib, uning kuzatuvini oçing." });
  }, [state.lastAlertStop, data.days, data.markets]);

  const stopped = !state.playing && state.lastAlertStop === day;
  const open = (code: string, i: number) =>
    navigate(
      demo
        ? `/radar/kuzatuv/demo/${encodeURIComponent(code)}?kun=${data.days[i]}`
        : `/radar/bozor/${encodeURIComponent(code)}?tab=kuzatuv&kun=${data.days[i]}`,
    );

  return (
    <div className="flex flex-col gap-5">
      <div className="-mb-2 flex justify-end">
        <SessionBadge id={watch.id} status={watch.status} />
      </div>
      <Timeline days={data.days} markers={markers} state={state} dispatch={dispatch} />
      {data.harm && data.harm.total > 0 && (
        <HarmCounter
          size="lg"
          label="Taxminiy zarar, barça bozorlar"
          value={data.harm.cumulative[day] ?? 0}
          low={data.harm.low[day]}
          high={data.harm.high[day]}
          method={data.harm.method_label}
          assumptions={data.harm.assumptions}
        />
      )}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ul className="grid auto-rows-fr grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3" aria-label="Bozorlar">
          {data.markets.map((m) => (
            <li key={m.code} className="flex">
              <Tile market={m} day={day} days={data.days} flash={stopped} onOpen={() => open(m.code, day)} />
            </li>
          ))}
        </ul>
        <Feed events={data.events} day={data.days[day]} onOpen={(e) => open(e.market.code, dayIndex.get(e.day) ?? 0)} />
      </div>
      <Legend />
    </div>
  );
}

const heatColor = (h: number) => `rgb(184 48 43 / ${(0.12 + 0.88 * Math.min(1, h)).toFixed(2)})`;

function Tile({ market, day, days, flash, onOpen }: { market: ReplayWallMarket; day: number; days: readonly string[]; flash: boolean; onOpen: () => void }) {
  const h = market.heat[day] ?? 0;
  const hot = h >= ALERT_HEAT;
  const change = market.change[day] ?? null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={clsx(
        "group flex w-full flex-col rounded-[var(--radius-panel)] border bg-sheet p-3 text-left transition-[box-shadow,border-color] duration-300",
        hot ? "border-carmine" : "border-rule hover:border-rule-strong",
      )}
      style={hot ? { boxShadow: `0 0 0 ${flash ? 3 : 1}px rgb(184 48 43 / ${flash ? 0.55 : 0.25}), 0 6px 22px -6px rgb(184 48 43 / ${(0.15 + 0.5 * h).toFixed(2)})` } : undefined}
      title={`${market.title}: ${formatDate(days[day])}`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 text-[13.5px] font-semibold leading-snug">{market.title}</span>
        {market.synthetic && <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber">sintetik</span>}
      </span>
      <MiniLine values={market.change} day={day} hot={hot} />
      <span className="flex items-baseline justify-between text-[12px] text-ink-soft">
        <span className="tnum">{change === null ? "—" : signedPct(change)}</span>
        <span className="tnum text-ink-faint">{shortDay(days[day])}</span>
      </span>
      <HeatRow heat={market.heat} day={day} />
    </button>
  );
}

/** The index change over the window, with a dot where the playhead is. */
function MiniLine({ values, day, hot }: { values: (number | null)[]; day: number; hot: boolean }) {
  const W = 180;
  const H = 38;
  const defined = values.filter((v): v is number => v !== null);
  if (defined.length < 2) return <span className="my-1 h-[38px] text-[12px] text-ink-faint">—</span>;
  const lo = Math.min(...defined);
  const hi = Math.max(...defined);
  const x = (i: number) => 3 + (i / Math.max(1, values.length - 1)) * (W - 6);
  const y = (v: number) => (hi === lo ? H / 2 : H - 5 - ((v - lo) / (hi - lo)) * (H - 10));
  let d = "";
  let gap = true;
  values.forEach((v, i) => {
    if (v === null) gap = true;
    else {
      d += `${gap ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      gap = false;
    }
  });
  const here = values[day];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="my-1 h-[38px] w-full" preserveAspectRatio="none" aria-hidden>
      <path d={d} fill="none" stroke={hot ? "#b8302b" : "#46526b"} strokeWidth={1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <line x1={x(day)} x2={x(day)} y1={0} y2={H} stroke="#16213b" strokeOpacity={0.25} vectorEffect="non-scaling-stroke" />
      {here !== null && here !== undefined && <circle cx={x(day)} cy={y(here)} r={3} fill={hot ? "#b8302b" : "#16213b"} />}
    </svg>
  );
}

/** One cell per day, redder with the strongest event of that day; the playhead day is outlined. */
function HeatRow({ heat, day }: { heat: number[]; day: number }) {
  return (
    <span className="mt-1.5 flex h-2.5 gap-px" aria-hidden>
      {heat.map((h, i) => (
        <span
          key={i}
          className={clsx("min-w-0 flex-1 rounded-[1px]", i === day && "outline outline-1 outline-offset-1 outline-ink")}
          style={{ background: h > 0 ? heatColor(h) : "#e9edf3" }}
        />
      ))}
    </span>
  );
}

function Feed({ events, day, onOpen }: { events: ReplayWallEvent[]; day: string; onOpen: (e: ReplayWallEvent) => void }) {
  return (
    <aside className="flex min-h-0 flex-col rounded-[var(--radius-panel)] border border-rule bg-sheet lg:max-h-[calc(100dvh-150px)]">
      <h2 className="border-b border-rule px-4 py-3 text-[14px] font-semibold">
        Signallar lentasi <span className="font-normal text-ink-faint">· {events.length}</span>
      </h2>
      {events.length === 0 ? (
        <p className="px-4 py-6 text-[13.5px] text-ink-faint">Bu davrda signal bölmadi.</p>
      ) : (
        <ul className="scroll-thin min-h-0 flex-1 divide-y divide-rule overflow-y-auto">
          {events.map((e) => (
            <li key={`${e.market.code}-${e.id}`}>
              <button
                type="button"
                onClick={() => onOpen(e)}
                className={clsx("flex w-full flex-col gap-0.5 px-4 py-2.5 text-left hover:bg-porcelain/70", e.day === day && "bg-saffron-50")}
              >
                <span className="flex items-center gap-2 text-[12px] text-ink-faint">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: KIND_COLOR[e.kind] }} aria-hidden />
                  <span className="tnum">{formatDate(e.day)}</span>
                  <span className="truncate font-medium text-ink-soft">{e.market.title}</span>
                </span>
                <span className="text-[13.5px] leading-snug">
                  <span className="font-medium">{KIND_LABEL[e.kind]}.</span> {e.text}
                </span>
                <span className="flex items-center justify-between text-[12px] text-ink-soft">
                  {accuracyText(e)}
                  <ArrowRight className="size-3.5 text-ink-faint" aria-hidden />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

function Legend() {
  return (
    <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-ink-soft">
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-6 rounded-[1px]" style={{ background: "linear-gradient(90deg, rgb(184 48 43 / 0.2), rgb(184 48 43))" }} aria-hidden /> kunlik issiqlik: şu kundagi eng küçli signal
      </span>
      <span>Yoruğ bozor: signal darajasiga yetdi. Signal darajasi aybni emas, tekşirişga asosni körsatadi.</span>
      <Link to="/radar" className="font-medium text-cobalt hover:underline">
        Bozor radariga qaytiş
      </Link>
    </p>
  );
}
