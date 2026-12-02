/* Market radar overview: what needs the inspector's attention first, then every market the radar
   watches. A market opens its charts and signals. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Archive, ArrowDownRight, ArrowRight, ArrowUpRight, FlaskConical, MonitorPlay, RefreshCw, Search, ShieldCheck, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { RiskMeter } from "../components/charts/RiskMeter";
import { Sparkline } from "../components/charts/Sparkline";
import { compact, signedPct } from "../components/charts/scale";
import { DialogShell } from "../components/LibraryDialogs";
import { DataDialog, DataIcon } from "../components/radar/DataDialog";
import { RadarHeader } from "../components/radar/RadarHeader";
import { Button, EmptyState, ErrorNote, Field, Input, Select, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { RadarLive, RadarMarketRow, RadarOverview } from "../lib/types";

const PAGE = 40;
const FRESH_MS = 15 * 60_000;

const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** The collector's raw error (English, with a URL) as a short reason; the full text stays in the tooltip. */
function errorHint(raw: string): string {
  const code = /\b(4\d\d|5\d\d)\b/.exec(raw)?.[1];
  if (code?.startsWith("5")) return `birja sayti xato qaytardi (${code})`;
  if (code) return `birja sayti söravni qabul qilmadi (${code})`;
  if (/timeout|timed out/i.test(raw)) return "birja sayti javob bermadi";
  if (/connect|resolve|network/i.test(raw)) return "tarmoq ulanmadi";
  return "nomaʼlum xato";
}

/** Pulses turquoise while the collector has written in the last 15 minutes; amber otherwise. */
export function LivePill({ live }: { live: RadarLive | undefined }) {
  if (!live) return null;
  const ok = live.last_ok_at ? Date.now() - new Date(live.last_ok_at).getTime() < FRESH_MS : false;
  const failing = !!live.last_error && (!live.last_ok_at || (live.last_error_at ?? "") > live.last_ok_at);
  // the last run read one page and not the other (UZEX answers each page on its own)
  const partial = !!live.last_error && live.last_error_at === live.last_ok_at;
  const text = ok
    ? `Jonli · soat ${hhmm(live.last_ok_at!)}`
    : failing
      ? `Birjadan yiğiş töxtagan: ${errorHint(live.last_error)}${live.last_error_at ? `, soat ${hhmm(live.last_error_at)}` : ""}`
      : live.last_ok_at
        ? `Oxirgi yiğiş: ${formatDateTime(live.last_ok_at)}`
        : "Kollektor hali işga tuşmagan";
  return (
    <span
      className={clsx(
        "inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1",
        ok ? "bg-turquoise/10 text-turquoise ring-turquoise/30" : "bg-amber-50 text-amber ring-amber/30",
      )}
      title={failing || partial ? live.last_error : undefined}
    >
      <span className="relative grid size-2 place-items-center" aria-hidden>
        {ok && <span className="absolute inline-flex size-full animate-ping rounded-full bg-turquoise opacity-50" />}
        <span className={clsx("relative size-2 rounded-full", ok ? "bg-turquoise" : "bg-amber-bar")} />
      </span>
      <span className="truncate">{text}</span>
    </span>
  );
}

function Change({ v }: { v: number | null }) {
  if (v === null || v === undefined) return null;
  const up = v > 0.005;
  const down = v < -0.005;
  return (
    <span className={clsx("inline-flex items-center gap-0.5 text-[13px] font-semibold tnum", up ? "text-carmine" : down ? "text-turquoise" : "text-ink-soft")}>
      {up && <ArrowUpRight className="size-3.5" aria-hidden />}
      {down && <ArrowDownRight className="size-3.5" aria-hidden />}
      {signedPct(v)}
    </span>
  );
}

const trendOf = (v: number | null) => (v === null || Math.abs(v) <= 0.005 ? "flat" : v > 0 ? "up" : "down");
const points = (spark: (number | null)[]) => spark.filter((x) => x !== null).length;
const marketLink = (code: string) => `/radar/bozor/${encodeURIComponent(code)}`;

/** Markets with open signals, riskiest first: the inspector's work for today. */
function Attention({ data, onSimulate }: { data: RadarOverview; onSimulate: () => void }) {
  const hot = data.markets.filter((m) => m.signals_open > 0).sort((a, b) => b.risk - a.risk);
  if (hot.length)
    return (
      <section aria-labelledby="attention" className="mb-8">
        <h2 id="attention" className="mb-3 text-[16px] font-semibold">
          Diqqat talab qiladi <span className="font-normal text-ink-faint">· {hot.length} ta bozor</span>
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {hot.map((m) => (
            <li key={m.code}>
              <Link
                to={marketLink(m.code)}
                className="group flex h-full flex-col gap-3 rounded-[var(--radius-panel)] border border-carmine/25 bg-sheet p-4 transition-shadow hover:shadow-[0_14px_34px_-24px_rgb(22_33_59/0.6)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-ink group-hover:text-cobalt">{m.title}</p>
                    <p className="text-[12.5px] text-ink-faint">{data.groups[m.group] ?? m.group}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-carmine px-2.5 py-0.5 text-[12.5px] font-semibold text-white tnum">{m.signals_open} signal</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <RiskMeter value={m.risk} />
                  <span className="inline-flex items-center gap-1 text-[13px] font-medium text-cobalt">
                    Körib çiqiş <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );

  const h = data.history;
  const collecting = h && h.days < h.first_screen_days;
  return (
    <section className="mb-8 flex flex-col gap-4 rounded-[var(--radius-panel)] border border-rule bg-sheet p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-turquoise" aria-hidden />
        <div>
          <p className="text-[15px] font-semibold text-ink">{collecting ? "Hozirça signal yöq: tarix yiğilmoqda" : "Oçiq signal yöq"}</p>
          <p className="mt-0.5 max-w-[70ch] text-[13.5px] leading-relaxed text-ink-soft">
            {collecting
              ? `Narx kelişuvini körish uçun bir neça kunlik narx kerak. ${h.days} savdo kuni yiğildi: birinçi tekşiriş (parallel narx) ${h.first_screen_days} kundan, barça tekşirişlar ${h.all_screens_days} kundan keyin işlaydi.`
              : `${data.totals.markets} ta bozor tekşirildi, shubhali holat topilmadi.`}
          </p>
          {collecting && (
            <div className="mt-2.5 h-1.5 w-full max-w-[320px] overflow-hidden rounded-full bg-porcelain" role="progressbar" aria-valuemin={0} aria-valuemax={h.first_screen_days} aria-valuenow={h.days} aria-label="Yiğilgan tarix">
              <div className="h-full rounded-full bg-turquoise" style={{ width: `${Math.min(100, (h.days / h.first_screen_days) * 100)}%` }} />
            </div>
          )}
        </div>
      </div>
      {data.live.demo && (
        <Button variant="outline" size="sm" icon={<FlaskConical className="size-4" aria-hidden />} onClick={onSimulate} className="shrink-0">
          Kartelni simulyatsiya qiliş
        </Button>
      )}
    </section>
  );
}

function MarketRow({ m, group }: { m: RadarMarketRow; group: string }) {
  const navigate = useNavigate();
  const to = marketLink(m.code);
  const enough = points(m.spark) > 1;
  return (
    <tr
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("a")) navigate(to);
      }}
      className="group cursor-pointer border-t border-rule/80 transition-colors hover:bg-porcelain/60"
    >
      <td className="py-3 pl-5 pr-3">
        <Link to={to} className="font-semibold text-ink outline-none group-hover:text-cobalt focus-visible:underline">
          {m.title}
        </Link>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-faint">
          {group}
          {m.synthetic_share > 0 && (
            <span className="rounded-full bg-amber-50 px-1.5 py-px text-[11px] font-semibold text-amber">Sintetik</span>
          )}
        </div>
      </td>
      <td className="px-3 py-3 text-right tnum">
        {m.last_price !== null && (
          <>
            <span className="font-semibold text-ink">{compact(m.last_price)}</span>
            <span className="block text-[11.5px] text-ink-faint">söm{m.unit ? ` / ${m.unit}` : ""}</span>
          </>
        )}
      </td>
      <td className="hidden px-3 py-3 sm:table-cell">
        {enough ? (
          <div className="flex items-center gap-3">
            <Sparkline values={m.spark} tone={trendOf(m.change_30d)} />
            <Change v={m.change_30d} />
          </div>
        ) : (
          <span className="text-[12.5px] text-ink-faint">tarix yiğilmoqda</span>
        )}
      </td>
      <td className="py-3 pl-3 pr-5 text-right">
        {m.signals_open > 0 && (
          <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-carmine px-2 py-0.5 text-[12px] font-semibold text-white tnum">{m.signals_open}</span>
        )}
      </td>
    </tr>
  );
}

function SimulateDialog({ open, onOpenChange, markets }: { open: boolean; onOpenChange: (v: boolean) => void; markets: RadarMarketRow[] }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const choices = markets.filter((m) => !m.auto && m.last_price !== null);
  const [market, setMarket] = useState("");
  const [members, setMembers] = useState(4);
  const [jump, setJump] = useState(14);
  const chosen = market || choices[0]?.code || "";
  const run = useMutation({
    mutationFn: () => api.radar.simulate(chosen, members, jump / 100),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["radar"] });
      toast.success(`Simulyatsiya qöşildi: ${r.sellers.length} ta soxta sotuvçi, ${r.signals} ta signal`);
      onOpenChange(false);
      navigate(`/radar/bozor/${encodeURIComponent(r.market)}`);
    },
  });
  const clear = useMutation({
    mutationFn: api.radar.clearSimulation,
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["radar"] });
      toast.success(`Simulyatsiya maʼlumotlari öçirildi: ${r.removed} ta yozuv`);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (chosen) run.mutate();
  };
  return (
    <DialogShell
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) run.reset();
      }}
      title="Kartel simulyatsiyasi"
      description="Tanlangan bozorga soxta sotuvçilar guruhi qöşiladi: ular bir vaqtda narxni kötaradi va hajmni kamaytiradi. Radar buni qanday tez topişini köriş uçun. Haqiqiy maʼlumotlarga tegmaydi."
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field label="Bozor" htmlFor="sim-market">
          <Select id="sim-market" value={chosen} onChange={(e) => setMarket(e.target.value)}>
            {choices.map((m) => (
              <option key={m.code} value={m.code}>
                {m.title}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Guruh aʼzolari: ${members} ta`} htmlFor="sim-members">
            <input id="sim-members" type="range" min={3} max={8} value={members} onChange={(e) => setMembers(Number(e.target.value))} className="w-full accent-cobalt" />
          </Field>
          <Field label={`Narx sakraşi: +${jump}%`} htmlFor="sim-jump">
            <input id="sim-jump" type="range" min={5} max={50} value={jump} onChange={(e) => setJump(Number(e.target.value))} className="w-full accent-cobalt" />
          </Field>
        </div>
        <ErrorNote error={run.error ?? clear.error} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-5">
          <Button type="button" variant="ghost" size="sm" icon={<Trash2 className="size-4" aria-hidden />} loading={clear.isPending} onClick={() => clear.mutate()}>
            Simulyatsiyani tozalaş
          </Button>
          <Button type="submit" variant="primary" loading={run.isPending} disabled={!chosen} icon={<FlaskConical className="size-4" aria-hidden />}>
            Simulyatsiya qiliş
          </Button>
        </div>
      </form>
    </DialogShell>
  );
}

export function RadarPage() {
  const qc = useQueryClient();
  const overview = useQuery({ queryKey: ["radar", "overview"], queryFn: api.radar.overview, refetchInterval: 30_000 });
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [simOpen, setSimOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);

  const scan = useMutation({
    mutationFn: api.radar.scan,
    onSuccess: (r) => {
      toast.success(r.started ? "Tekşiriş boşlandi: natija bir neça soniyada çiqadi" : "Tekşiriş allaqaçon ketmoqda");
      for (const ms of [3_000, 10_000, 25_000]) setTimeout(() => qc.invalidateQueries({ queryKey: ["radar"] }), ms);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Tekşiriş boşlanmadi"),
  });

  const data = overview.data;
  const groups = data?.groups ?? {};
  const markets = useMemo(() => data?.markets ?? [], [data]);
  const presentGroups = useMemo(() => [...new Set(markets.map((m) => m.group))].sort((a, b) => (groups[a] ?? a).localeCompare(groups[b] ?? b)), [markets, groups]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return markets
      .filter((m) => (!q || m.title.toLowerCase().includes(q) || m.code.includes(q)) && (!group || m.group === group))
      .sort((a, b) => b.signals_open - a.signals_open || b.risk - a.risk || a.title.localeCompare(b.title));
  }, [markets, query, group]);
  const t = data?.totals;

  return (
    <>
      <RadarHeader
        title="Bozor radari"
        lead="Tovar birjasidagi barça bozorlar avtomatik tekşiriladi. Til biriktiriş yoki ustun mavqe belgisi topilsa, u şu yerda Raqobat töğrisidagi qonun moddasi bilan çiqadi."
        meta={
          data && (
            <>
              <LivePill live={data.live} />
              <span className="text-[13px] text-ink-soft tnum">
                {t?.markets} bozor · {t?.sellers} sotuvçi · bugun {t?.lots_today} lot
              </span>
            </>
          )
        }
        actions={
          <>
            {data?.live.demo && (
              <Button variant="ghost" size="sm" icon={<FlaskConical className="size-4" aria-hidden />} onClick={() => setSimOpen(true)}>
                Simulyatsiya
              </Button>
            )}
            <Link
              to="/radar/kuzatuv"
              className="inline-flex h-8 items-center justify-center gap-2 rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-3 text-[13.5px] font-medium text-ink transition-colors hover:border-ink-faint hover:bg-porcelain/60"
            >
              <MonitorPlay className="size-4" aria-hidden /> Kuzatuv devori
            </Link>
            <Link
              to="/radar/kuzatuv?demo=1"
              title="Sintetik bozor dunyosining ötgan davrdagi yozuvi: kelişuvlar ataylab qöşilgan"
              className="inline-flex h-8 items-center justify-center gap-2 rounded-[var(--radius-ctl)] border border-amber/50 bg-amber-50 px-3 text-[13.5px] font-semibold text-amber transition-colors hover:brightness-95"
            >
              <Archive className="size-4" aria-hidden /> Demo arxiv
            </Link>
            <Button variant="ghost" size="sm" icon={<DataIcon className="size-4" aria-hidden />} onClick={() => setDataOpen(true)}>
              Maʼlumotlar
            </Button>
            <Button variant="outline" size="sm" loading={scan.isPending} icon={<RefreshCw className="size-4" aria-hidden />} onClick={() => scan.mutate()}>
              Qayta tekşiriş
            </Button>
          </>
        }
      />

      <ErrorNote error={overview.error} />
      {overview.isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner className="size-6" />
        </div>
      )}

      {data && !markets.length && (
        <section className="rounded-[var(--radius-panel)] border border-rule bg-sheet">
          <EmptyState title="Hali bozor maʼlumoti yöq">
            <p>
              Birjadan jonli yiğiş uçun <code className="rounded bg-porcelain px-1.5 py-0.5 text-[13px]">python manage.py radar_collect --loop --scan</code> buyruğini işga tuşiring.
            </p>
          </EmptyState>
        </section>
      )}

      {data && !!markets.length && <Attention data={data} onSimulate={() => setSimOpen(true)} />}

      {!!markets.length && (
        <section aria-labelledby="all-markets" className="overflow-hidden rounded-[var(--radius-panel)] border border-rule bg-sheet">
          <div className="flex flex-wrap items-center gap-3 border-b border-rule px-5 py-3.5">
            <h2 id="all-markets" className="mr-auto text-[16px] font-semibold">
              Barça bozorlar <span className="font-normal text-ink-faint tnum">· {rows.length}</span>
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
              <Input value={query} onChange={(e) => (setQuery(e.target.value), setShown(PAGE))} placeholder="Qidiriş" className="pl-9" aria-label="Bozorlarni qidiriş" />
            </div>
            <Select value={group} onChange={(e) => (setGroup(e.target.value), setShown(PAGE))} aria-label="Tovar guruhi" className="w-full sm:w-auto sm:min-w-[190px]">
              <option value="">Barça guruhlar</option>
              {presentGroups.map((g) => (
                <option key={g} value={g}>
                  {groups[g] ?? g}
                </option>
              ))}
            </Select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[14px]">
              <thead>
                <tr className="text-left text-[12px] text-ink-faint">
                  <th scope="col" className="py-2.5 pl-5 pr-3 font-semibold">
                    Bozor
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                    Narx
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-semibold sm:table-cell">
                    30 kunlik yönaliş
                  </th>
                  <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold">
                    Signal
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((m) => (
                  <MarketRow key={m.code} m={m} group={groups[m.group] ?? m.group} />
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className="px-5 py-10 text-center text-[14px] text-ink-soft">Bu filtrga mos bozor yöq.</p>}
          {rows.length > shown && (
            <div className="border-t border-rule px-5 py-3 text-center">
              <Button variant="ghost" size="sm" onClick={() => setShown((s) => s + PAGE)}>
                Yana {Math.min(PAGE, rows.length - shown)} ta bozor
              </Button>
            </div>
          )}
        </section>
      )}

      <DataDialog open={dataOpen} onOpenChange={setDataOpen} />
      {data?.live.demo && <SimulateDialog open={simOpen} onOpenChange={setSimOpen} markets={markets} />}
    </>
  );
}
