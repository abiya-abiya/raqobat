/* "Statistik ekranlar (Imhof)": the five price-distribution screens as small multiples with their baseline
   band, and the classifier's probability below them with the alarm threshold. One hover (or the arrow keys)
   moves a crosshair through every chart and fills the readout line. The model is trained on synthetic worlds
   only, and the popover says so. */
import * as Popover from "@radix-ui/react-popover";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ExternalLink, Info } from "lucide-react";
import { useId, useMemo, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { SCREEN_HINT, SCREEN_ORDER, alarmRanges, bandPath, dayReadout, fmtProb, fmtScreen, lastReadable, linePath, sparkDomain } from "../../lib/imhof";
import type { ImhofScreen, RadarImhof } from "../../lib/types";
import { BAND, EMPHASIS, GRID, INK_FAINT, SERIES } from "../charts/palette";
import { linear, nearest } from "../charts/scale";
import { ErrorNote, Spinner } from "../ui";

const W = 240; // the drawing's own width; the SVG scales to its box

function Explain() {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label="Statistik ekranlar haqida"
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-ctl)] px-2 py-1 text-[12.5px] font-semibold text-ink-soft ring-1 ring-rule transition-colors hover:bg-porcelain hover:text-ink"
        >
          <Info className="size-3.5" aria-hidden />
          Bu nima?
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="end"
          sideOffset={6}
          collisionPadding={16}
          className="z-50 w-[min(460px,calc(100vw-32px))] rounded-[var(--radius-panel)] border border-rule bg-sheet p-5 text-[13.5px] leading-relaxed text-ink-soft shadow-[var(--shadow-overlay)] data-[state=open]:animate-[pop_160ms_ease-out]"
        >
          <h4 className="text-[15px] font-semibold text-ink">Statistik ekranlar (Imhof)</h4>
          <p className="mt-2">
            Raqobat organlari (masalan, Şveysariya COMCO) kelişuvni sotuvçilar narxlarining taqsimotidan izlaydi. Kelişuvda narxlar tarqoqligi
            (CV) pasayadi, taqsimot «uçli» bölib (kurtosis ösadi), eng past ikki narx orasidagi nisbiy masofa va assimetriya özgaradi.
          </p>
          <p className="mt-2">
            Huber va Imhof (2019) bu ekranlarni mashinaviy öqitiş modeliga beradi. Bizda ham şunday: kiçik logistik regressiya ekranlarning
            oxirgi 10 kunlik medianasi oldingi 30 kunlik bazadan qanday özgarganini baholab, «kelişuv ehtimoli»ni beradi. Ehtimol chegaradan
            ketma-ket bir necha kun yuqori tursa, signal çiqadi.
          </p>
          <p className="mt-2 rounded-[var(--radius-ctl)] bg-porcelain px-3 py-2 text-ink">
            <b>Halol çegara.</b> Model faqat sintetik dunyolarda öqitilgan va haqiqiy kelişuvlarda sinalmagan. Ehtimol tekşiruv uçun belgi,
            xulosa emas. Qoida ekranlaridan sekinroq va ularning bir qismini topadi.
          </p>
          <ul className="mt-3 space-y-1 text-[12.5px]">
            <li>
              <a
                className="inline-flex items-center gap-1 text-cobalt hover:underline"
                href="https://sonar.ch/documents/305523/files/WP_SES_484.pdf"
                target="_blank"
                rel="noreferrer"
              >
                Imhof, SES Working Paper 484 (2017)
                <ExternalLink className="size-3" aria-hidden />
              </a>
            </li>
            <li>
              <a
                className="inline-flex items-center gap-1 text-cobalt hover:underline"
                href="https://folia.unifr.ch/documents/309311/files/machinelearningwithscreensfordetectingbidriggingcartels.pdf"
                target="_blank"
                rel="noreferrer"
              >
                Huber va Imhof, Machine learning with screens for detecting bid-rigging cartels (2019)
                <ExternalLink className="size-3" aria-hidden />
              </a>
            </li>
          </ul>
          <Popover.Arrow className="fill-sheet" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

interface Hover {
  index: number | null;
  set: (i: number | null) => void;
}

/** Pointer and arrow-key handling shared by every chart of the panel. */
function useCrosshair(n: number, hover: Hover) {
  return {
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      hover.set(nearest(e.clientX - r.left, 0, r.width, n));
    },
    onPointerLeave: () => hover.set(null),
    onKeyDown: (e: KeyboardEvent<SVGSVGElement>) => {
      if (!n) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const d = e.key === "ArrowLeft" ? -1 : 1;
        hover.set(Math.min(n - 1, Math.max(0, (hover.index ?? n - 1) + (hover.index === null ? 0 : d))));
      } else if (e.key === "Escape") hover.set(null);
    },
    onBlur: () => hover.set(null),
  };
}

function SmallMultiple({ res, name, hover }: { res: RadarImhof; name: ImhofScreen; hover: Hover }) {
  const col = res.screens[name];
  const n = res.days.length;
  const H = 56;
  const geo = useMemo(() => {
    const x = (i: number) => (n > 1 ? (i * W) / (n - 1) : W / 2);
    const y = linear(sparkDomain(col.value, col.base_lo, col.base_hi), [H - 3, 3]);
    return { x, y };
  }, [col, n]);
  const handlers = useCrosshair(n, hover);
  const shown = hover.index ?? n - 1;
  const value = col.value[shown];
  const known = col.value.some((v) => v !== null);
  return (
    <div className="min-w-0 rounded-[var(--radius-ctl)] border border-rule/70 bg-porcelain/40 p-3">
      <div className="flex min-h-[2.6em] items-start justify-between gap-2">
        <h4 className="line-clamp-2 text-[12.5px] font-semibold leading-tight text-ink" title={SCREEN_HINT[name]}>
          {col.label}
        </h4>
        <span className="tnum shrink-0 text-[14px] font-semibold text-ink">{fmtScreen(name, value)}</span>
      </div>
      {known ? (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${col.label}: kunlik qiymat, kulrang yöl oldingi 30 kunlik baza. Strelkalar kunlar böyiça yuradi.`}
          tabIndex={0}
          className="mt-1 block h-14 w-full touch-pan-y rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-cobalt/50"
          {...handlers}
        >
          <path d={bandPath(col.base_lo, col.base_hi, geo.x, geo.y)} fill={INK_FAINT} opacity={0.16} />
          <path d={linePath(col.recent, geo.x, geo.y)} fill="none" stroke={INK_FAINT} strokeWidth={1.25} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          <path d={linePath(col.value, geo.x, geo.y)} fill="none" stroke={SERIES[0]} strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {hover.index !== null && <line x1={geo.x(hover.index)} x2={geo.x(hover.index)} y1={0} y2={H} stroke={EMPHASIS} strokeWidth={1} vectorEffect="non-scaling-stroke" />}
        </svg>
      ) : (
        <p className="mt-1 grid h-14 place-items-center text-[12px] text-ink-faint">Bu ekran uçun sotuvçilar yetmaydi</p>
      )}
      <p className="mt-1 text-[11.5px] leading-snug text-ink-faint">{SCREEN_HINT[name]}</p>
    </div>
  );
}

function ProbabilityChart({ res, hover }: { res: RadarImhof; hover: Hover }) {
  const n = res.days.length;
  const H = 96;
  const y = useMemo(() => linear([0, 1], [H - 4, 4]), []);
  const x = (i: number) => (n > 1 ? (i * W) / (n - 1) : W / 2);
  const handlers = useCrosshair(n, hover);
  const ranges = useMemo(() => alarmRanges(res.days, res.alarms), [res]);
  const thr = res.threshold;
  return (
    <div className="flex gap-1.5">
      {/* the axis sits in its own gutter, so its labels never cover the threshold line */}
      <div className="relative w-9 shrink-0" aria-hidden>
        {[1, 0.5, 0].map((t) => (
          <span key={t} className="tnum absolute right-0 -translate-y-1/2 text-[11px] text-ink-faint" style={{ top: `${(y(t) / H) * 100}%` }}>
            {Math.round(t * 100)}%
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Kelişuv ehtimoli. Chegara ${fmtProb(thr)}; ${ranges.length} ta signal oraliği. Strelkalar kunlar böyiça yuradi.`}
          tabIndex={0}
          className="block h-28 w-full touch-pan-y rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-cobalt/50"
          {...handlers}
        >
          {[0, 0.5, 1].map((t) => (
            <line key={t} x1={0} x2={W} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {ranges.map(([a, z]) => (
            <rect key={a} x={x(a) - W / n / 2} width={x(z) - x(a) + W / n} y={0} height={H} fill={BAND.high} opacity={0.1} />
          ))}
          {thr !== null && <line x1={0} x2={W} y1={y(thr)} y2={y(thr)} stroke={BAND.high} strokeWidth={1.25} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />}
          <path d={linePath(res.probability, x, y)} fill="none" stroke={EMPHASIS} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {hover.index !== null && <line x1={x(hover.index)} x2={x(hover.index)} y1={0} y2={H} stroke={EMPHASIS} strokeWidth={1} vectorEffect="non-scaling-stroke" />}
        </svg>
        {thr !== null && (
          <span
            className="tnum pointer-events-none absolute right-1 -translate-y-full text-[11px] font-semibold"
            style={{ top: `${(1 - thr) * 100 * ((H - 8) / H) + (4 / H) * 100}%`, color: BAND.high }}
          >
            chegara {fmtProb(thr)}
          </span>
        )}
      </div>
    </div>
  );
}

export function ImhofPanel({ code, days }: { code: string; days?: number }) {
  const q = useQuery({ queryKey: ["radar", "imhof", code, days], queryFn: () => api.radar.imhof(code, days), placeholderData: (prev) => prev });
  const [index, setIndex] = useState<number | null>(null);
  const titleId = useId();
  const res = q.data;
  const hover: Hover = { index, set: setIndex };
  const modelOn = !!res?.model && res.threshold !== null;
  const hasData = !!res && res.days.length > 1 && (res.screens.cv.value.some((v) => v !== null) || res.probability.some((v) => v !== null));
  const shown = res && res.days.length ? (index ?? lastReadable(res.sellers)) : null;
  const read = res && shown !== null ? dayReadout(res, shown) : null;

  return (
    <figure className="min-w-0" aria-labelledby={titleId}>
      <figcaption className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 id={titleId} className="text-[15px] font-semibold text-ink">
            Statistik ekranlar (Imhof)
          </h3>
          <p className="mt-0.5 text-[13px] text-ink-faint">
            Kun böyiça sotuvçilar narxlarining taqsimoti. Kulrang yöl: oldingi 30 kunlik baza, uzilgan çiziq: oxirgi 10 kunlik mediana.
            {res?.synthetic && " Maʼlumot sintetik."}
          </p>
        </div>
        <Explain />
      </figcaption>

      {q.isLoading && (
        <div className="grid place-items-center py-10">
          <Spinner className="size-5" />
        </div>
      )}
      <ErrorNote error={q.error} />
      {res && !hasData && (
        <p className="mt-3 grid place-items-center rounded-[var(--radius-ctl)] bg-porcelain/60 py-8 text-[13.5px] text-ink-faint">
          Ekranlar uçun bu davrda sotuvçilar yoki kunlar yetmaydi (kamida uç sotuvçi va 40 kun kerak).
        </p>
      )}
      {res && hasData && read && (
        <>
          <p className="tnum mt-3 min-h-[2.5rem] text-[13px] leading-snug text-ink-soft" aria-live="polite">
            <b className="text-ink">{formatDate(read.day)}</b>: {read.sellers} ta sotuvçi
            {read.rows.map((r) => (
              <span key={r.key} className={clsx("ml-2", r.outside && "font-semibold text-ink")}>
                {r.label.split(" (")[0]} {r.value}
                {r.outside ? " ↕" : ""}
              </span>
            ))}
            {modelOn && (
              <>
                <span className={clsx("ml-2 font-semibold", read.above ? "text-carmine" : "text-ink")}>Kelişuv ehtimoli {read.probability}</span>
                {read.drivers && read.above && <span className="ml-1">; asosiy belgilar: {read.drivers}</span>}
              </>
            )}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {SCREEN_ORDER.map((name) => (
              <SmallMultiple key={name} res={res} name={name} hover={hover} />
            ))}
          </div>
          <div className="mt-4">
            <h4 className="text-[13px] font-semibold text-ink">Kelişuv ehtimoli</h4>
            {modelOn ? (
              <>
                <ProbabilityChart res={res} hover={hover} />
                <p className="mt-1 text-[12.5px] text-ink-faint">
                  Ehtimol {fmtProb(res.threshold)} dan {res.streak_days} kun ketma-ket yuqori tursa, «Statistik ekran (Imhof)» signali çiqadi
                  {res.alarms.length ? `; bu davrda ${res.alarms.length} marta çiqdi.` : "; bu davrda çiqmadi."} Model sintetik dunyolarda öqitilgan.
                </p>
              </>
            ) : (
              <p className="mt-1 text-[13px] text-ink-faint">Öqitilgan model fayli yöq: faqat ekranlar körsatiladi (radar_train_imhof buyruği bilan yaratiladi).</p>
            )}
          </div>
        </>
      )}
    </figure>
  );
}
