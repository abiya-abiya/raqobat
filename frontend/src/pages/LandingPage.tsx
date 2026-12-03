/* The public face of Market Pulse: what the radar sees on the exchange, how a signal becomes a case, what
   it measures and what it cannot know. Live figures (markets, sellers, the benchmark) come from the API;
   the small drawings are illustrations, marked as such. */
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import {
  Activity,
  Coins,
  FolderSearch,
  Gavel,
  Globe,
  Network,
  PlayCircle,
  Radar as RadarIcon,
  Scale,
  ScanSearch,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Aurora, AnimatedNumber, BrushStroke, Girih, Marquee, Reveal, SpotlightCard } from "../components/fx";
import { DotField, Grain, MeshBackdrop, NightFloor } from "../components/bg/Backdrop";
import { useNear } from "../components/bg/useLater";
import { Logo } from "../components/Logo";
import { api } from "../lib/api";
import { percent } from "../lib/format";

const BRAND = "Market Pulse";

const LAWS = [
  "10-modda. Şaxslar guruhi",
  "11-modda. Tovarning monopol yuqori narxi",
  "13-modda. Ustun mavqe: uluş 40% va undan ortiq",
  "18-modda. Ustun mavqeni suiisteʼmol qilişni taqiqlaş",
  "19-modda. Raqobatga qarşi kelişuvlar va muvofiqlaştirilgan harakatlar",
  "29-modda. Savdolarda raqobatni çeklaşga qarşi talablar",
  "32-modda. Axborot oliş huquqi",
];

const STEPS = [
  { icon: Globe, title: "Yiğiş", text: "Birjaning oçiq sahifalaridan lot va bitimlar; har bir sahifa arxivga yoziladi." },
  { icon: SlidersHorizontal, title: "Tozalaş", text: "Dollar kursi taʼsiri olib taşlanadi, litr va dona tonnaga keltiriladi." },
  { icon: ScanSearch, title: "Ekranlar", text: "Beşta qoida va Imhof statistik ekrani narx va hajm izlarini qidiradi." },
  { icon: Gavel, title: "Modda", text: "Modda faktlardan tanlanadi: neçta mustaqil taraf, qança uluş." },
  { icon: PlayCircle, title: "Kuzatuv", text: "Bozor kunma-kun öynatiladi, aniq belgida tasma özi töxtaydi." },
  { icon: FolderSearch, title: "Tergov", text: "Inspektor taxtada iplarni bağlaydi, xulosa DOCX bölib çiqadi." },
];

const LIMITS: [string, string][] = [
  ["Signal isbot emas", "Birga ösişning qonuniy sababi bölişi mumkin: xarajat, soliq, import narxi. Qarorni inspektor qabul qiladi."],
  ["Tarix yiğiş boşlangan kundan", "Birja faqat bugungi lotlarni körsatadi. Undan oldingi davr demo uçun sintetik va aniq belgilangan: Namuna sotuvçilar."],
  ["Sinov sintetik dunyoda", "Aniqlik biz yasagan dunyoda ölçangan. Haqiqiy backtest uçun Qömitadan sanali tarix kerak."],
  ["Bitimda sotuvçi yöq", "UZEX bitimlarida sotuvçi nomi körsatilmaydi, şuning uçun hajm ekranlari bozor darajasida işlaydi."],
  ["Uluş birja hajmidan", "Uluş butun bozordan emas, birja hajmidan; 13-moddadagi tuşum çegarasini tekşirib bölmaydi."],
  ["Çakana maʼlumot sintetik", "Haqiqiy fiskal çeklar uçun Soliq qömitasi bilan kelişuv kerak."],
];

const comma = (digits: number) => (n: number) => n.toFixed(digits).replace(".", ",");
const bln = (n: number) => n / 1e9;

/** The liquefied gas market's harm estimate, live from the API (the same figure the market page shows). */
function useGasHarm() {
  const q = useQuery({ queryKey: ["radar", "summary", "lpg"], queryFn: () => api.radar.summary("lpg"), staleTime: 300_000 });
  const h = q.data?.harm;
  return h && h.status === "ok" ? h : null;
}

/* ---------------------------------------------------------------- nav */

function Nav() {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header
      className={clsx(
        "fixed inset-x-0 top-0 z-40 transition-[background,box-shadow,backdrop-filter] duration-300",
        solid ? "bg-night/95 shadow-[0_1px_0_rgb(255_255_255/0.08)] backdrop-blur-xl" : "bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-8 px-5 sm:px-8">
        <Link to="/" className="flex items-center gap-2.5 text-white" aria-label={BRAND}>
          <Logo className="size-9" title={BRAND} />
          <span className="text-[17px] font-semibold">{BRAND}</span>
        </Link>
        <nav className="hidden items-center gap-7 text-[14.5px] text-white/70 md:flex" aria-label="Sahifa bölimlari">
          <a href="#muammo" className="transition-colors hover:text-white">
            Muammo
          </a>
          <a href="#jarayon" className="transition-colors hover:text-white">
            Qanday işlaydi
          </a>
          <a href="#imkoniyatlar" className="transition-colors hover:text-white">
            Imkoniyatlar
          </a>
          <a href="#halollik" className="transition-colors hover:text-white">
            Çeklovlar
          </a>
        </nav>
        <Link
          to="/radar"
          className="btn-shine ml-auto inline-flex h-10 items-center rounded-full bg-white px-5 text-[14.5px] font-semibold text-night transition-transform hover:scale-[1.03]"
        >
          Radarni oçiş
        </Link>
      </div>
    </header>
  );
}

/* ---------------------------------------------------------------- hero */

/** Decorative: six sellers' prices that drift apart, then four of them rise together inside a signal window. */
function RadarArt() {
  const reduce = useReducedMotion();
  const lines = [0, 1, 2, 3, 4, 5].map((k) => {
    const pts: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const x = 10 + i * 6;
      const wobble = Math.sin(i * 0.7 + k * 1.9) * 4 + Math.cos(i * 0.31 + k) * 3;
      const rise = i < 34 ? 0 : i < 42 ? ((i - 34) / 8) * 70 : 70;
      pts.push(`${i ? "L" : "M"}${x},${(190 - k * 9 + wobble - (k < 4 ? rise : rise * 0.25)).toFixed(1)}`);
    }
    return pts.join("");
  });
  const colors = ["#257de0", "#f47230", "#00b894", "#f2a600", "rgba(255,255,255,0.35)", "rgba(255,255,255,0.35)"];
  return (
    <svg viewBox="0 0 380 240" className="h-auto w-full" aria-hidden>
      <rect x={10 + 34 * 6} y={20} width={8 * 6 + 12} height={200} fill="#ff6b5e" opacity={0.12} rx={6} />
      <rect x={10 + 34 * 6} y={20} width={8 * 6 + 12} height={3} fill="#ff6b5e" opacity={0.8} rx={1.5} />
      <text x={10 + 34 * 6 + 6} y={38} fontSize={11} fontWeight={600} fill="rgba(255,255,255,0.7)">
        Parallel narx
      </text>
      {[60, 110, 160, 210].map((y) => (
        <line key={y} x1={10} x2={370} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" />
      ))}
      {lines.map((d, k) => (
        <motion.path
          key={k}
          d={d}
          fill="none"
          stroke={colors[k]}
          strokeWidth={k < 4 ? 2 : 1.25}
          strokeLinejoin="round"
          strokeLinecap="round"
          initial={{ pathLength: reduce ? 1 : 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.8, delay: 0.4 + k * 0.08, ease: [0.16, 1, 0.3, 1] }}
        />
      ))}
    </svg>
  );
}

/** The hero's right side: a replay frame stopped on an alert, with the running harm estimate. */
function HeroRadar() {
  const harm = useGasHarm();
  const stats = useQuery({ queryKey: ["radar", "stats"], queryFn: api.radar.stats, staleTime: 60_000 });
  const precision = stats.data?.benchmark?.precision_mean;
  return (
    <div className="relative rounded-[22px] bg-white/[0.05] p-5 ring-1 ring-white/12 backdrop-blur-md sm:p-6">
      <div className="flex items-center gap-2 text-[13px] text-white/70">
        <span className="relative flex size-2.5" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-carmine/70 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2.5 rounded-full bg-[#ff6b5e]" />
        </span>
        Kuzatuv · Suyultirilgan gaz
        <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-saffron">namuna</span>
      </div>
      <div className="mt-3">
        <RadarArt />
      </div>
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 1.6, ease: [0.16, 1, 0.3, 1] }}
        className="mt-3 rounded-[14px] border border-[#ff6b5e]/40 bg-[#ff6b5e]/10 p-4"
      >
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#ff9a90]">Alert · tasma töxtadi</p>
        <p className="mt-1 text-[15px] font-semibold text-white">4 mustaqil sotuvçi narxni bir haftada birga kötardi</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div className="text-[12.5px] leading-relaxed text-white/65">
            <p>19 va 29-modda: faktlardan tanlangan</p>
            <p>Sintetik sinovdagi aniqlik: {precision != null ? percent(precision) : "…"}</p>
          </div>
          <div className="text-right">
            <p className="text-[11.5px] text-white/55">Taxminiy zarar</p>
            <p className="font-serif text-[26px] font-semibold leading-none text-saffron">
              {harm ? <AnimatedNumber value={bln(harm.central)} duration={2.2} format={comma(1)} /> : "…"} <span className="text-[15px]">mlrd söm</span>
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function Hero() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 120]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, reduce ? 1 : 0.2]);
  const overview = useQuery({ queryKey: ["radar", "overview"], queryFn: api.radar.overview, staleTime: 60_000 });
  const stats = useQuery({ queryKey: ["radar", "stats"], queryFn: api.radar.stats, staleTime: 60_000 });
  const delay = stats.data?.benchmark?.median_delay_days;
  const facts: [string, string][] = [
    [overview.data ? String(overview.data.totals.markets) : "…", "bozor"],
    [overview.data ? String(overview.data.totals.sellers) : "…", "sotuvçi"],
    ["7", "modda"],
    [delay != null ? comma(1)(delay) : "…", "kun: sinovda aniqlaş keçikişi"],
  ];

  return (
    <section ref={ref} className="relative overflow-hidden bg-night pb-24 pt-32 text-white sm:pt-36">
      <Aurora />
      <Girih opacity={0.07} />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-night" aria-hidden />
      <div className="relative mx-auto grid max-w-[1240px] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.08fr_0.92fr]">
        <motion.div style={{ y, opacity: fade }}>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[13px] text-white/75"
          >
            <span className="size-1.5 rounded-full bg-glow-turquoise shadow-[0_0_12px_2px_rgb(34_184_173/0.8)]" aria-hidden />
            Raqobat qömitasi xakatoni, 3-trek: bozorlar va narxlar monitoringi
          </motion.p>
          <h1 className="mt-7 font-serif text-[clamp(36px,4.3vw,62px)] font-semibold leading-[1.06] tracking-[-0.02em] [font-variation-settings:'opsz'_72]">
            <motion.span
              className="block"
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
            >
              Kartel birjada iz qoldiradi.
            </motion.span>
            <motion.span
              className="grad-text block pb-1"
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
            >
              {BRAND} uni erta köradi.
            </motion.span>
          </h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.5 }}
            className="mt-6 max-w-[58ch] text-[17px] leading-relaxed text-white/70"
          >
            {BRAND} tovar birjasidagi barça bozorlarni har kuni kuzatadi. Sotuvçilar narxni birga kötarsa, hajmni uşlab qolsa yoki
            ustun mavqedagi sotuvçi narxni sakratsa, signal qonun moddasi, dalillari va söm hisobidagi taxminiy zarar bilan inspektorga
            çiqadi.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.65 }}
            className="mt-9 flex flex-wrap items-center gap-3"
          >
            <Link
              to="/radar"
              className="btn-shine inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-saffron to-saffron-deep px-7 text-[15.5px] font-semibold text-night shadow-[0_12px_40px_-10px_rgb(255_216_107/0.7)] transition-transform hover:scale-[1.03]"
            >
              <RadarIcon className="size-4" aria-hidden /> Radarni oçiş
            </Link>
            <Link
              to="/radar/kuzatuv?demo=1"
              className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-6 text-[15px] font-medium text-white/90 transition-colors hover:border-white/50 hover:bg-white/5"
            >
              <PlayCircle className="size-4" aria-hidden /> Kuzatuv devori
            </Link>
          </motion.div>
          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.85 }}
            className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-[14px] text-white/60"
          >
            {facts.map(([n, label]) => (
              <li key={label}>
                <span className="tnum mr-1.5 text-[20px] font-semibold text-white">{n}</span>
                {label}
              </li>
            ))}
          </motion.ul>
        </motion.div>
        <motion.div
          className="hidden sm:block"
          initial={{ opacity: 0, y: 40, rotate: 1.5 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
        >
          <HeroRadar />
        </motion.div>
      </div>

      <div className="relative mt-20">
        <Marquee speed={70}>
          {LAWS.map((l) => (
            <span
              key={l}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-[13.5px] text-white/70"
            >
              <Scale className="size-3.5 text-saffron" aria-hidden />
              Raqobat töğrisida, {l}
            </span>
          ))}
        </Marquee>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- the problem */

function Why() {
  const overview = useQuery({ queryKey: ["radar", "overview"], queryFn: api.radar.overview, staleTime: 60_000 });
  const items: { value: number; format?: (n: number) => string; unit: string; text: string }[] = [
    { value: 31, unit: "kompaniya", text: "Propan işi, 2025-yil noyabr – 2026-yil yanvar: 31 ta importyor buzuvçi deb topilgan, 12 tasi kelişilgan harakatda." },
    { value: 28.9, format: comma(1), unit: "mlrd söm", text: "Şu iş böyiça solingan jarima. Qaror narx allaqaçon ösgandan keyin çiqqan." },
    { value: 34.1, format: comma(1), unit: "mlrd söm", text: "Byudjetga undiriş. Qaror haqidagi xabar 2026-yil 30-martda çiqqan." },
    { value: overview.data?.totals.markets ?? 218, unit: "bozor", text: `${BRAND} birjadagi har bir tovarni bozorga ajratib, hammasini kuzatadi.` },
  ];
  return (
    <section id="muammo" className="relative isolate scroll-mt-16 overflow-hidden bg-porcelain py-24 sm:py-28">
      <MeshBackdrop />
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <Reveal>
          <h2 className="max-w-[24ch] font-serif text-[clamp(30px,3.4vw,46px)] font-semibold leading-[1.1] tracking-[-0.015em]">
            Kartel işi hozir narx allaqaçon ösgandan keyin oçiladi.
          </h2>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="mt-5 max-w-[64ch] text-[17px] leading-relaxed text-ink-soft">
            Birjada har kuni yuzlab lot va minglab bitim bor, ularni qölda kuzatib bölmaydi. {BRAND} belgilar paydo bölgan kunlardayoq
            signal va tayyor dalillar töplamini beradi, inspektor esa tekşiruvni boşlaş yoki boşlamaslikni hal qiladi.
          </p>
        </Reveal>
        <div className="relative mt-14 grid gap-px overflow-hidden rounded-[18px] bg-rule sm:grid-cols-2 lg:grid-cols-4">
          {items.map(({ value, format, unit, text }, i) => (
            <Reveal key={unit} delay={i * 0.08} className="bg-sheet p-7">
              <div className="flex items-baseline gap-2">
                <AnimatedNumber value={value} format={format} className="font-serif text-[52px] font-semibold leading-none tracking-[-0.03em] text-ink" />
                <span className="text-[17px] font-medium text-ink-soft">{unit}</span>
              </div>
              <BrushStroke className="-mt-1 h-4 w-28" color={i < 3 ? "#ff8a7e" : "var(--color-saffron)"} delay={0.2 + i * 0.1} variant={(i % 2) as 0 | 1} />
              <p className="mt-3 text-[14.5px] leading-relaxed text-ink-soft">{text}</p>
            </Reveal>
          ))}
        </div>
        <p className="mt-4 text-[12.5px] text-ink-faint">Propan işi raqamlari kun.uz xabaridan (2026-03-30); Qömita qarorining töliq matni körilmagan.</p>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- process */

function Process() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "end 60%"] });
  const draw = useTransform(scrollYProgress, [0, 1], [reduce ? 1 : 0, 1]);
  return (
    <section id="jarayon" className="relative isolate scroll-mt-16 overflow-hidden bg-sheet py-24 sm:py-28">
      <DotField />
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <Reveal>
          <h2 className="font-serif text-[clamp(30px,3.4vw,46px)] font-semibold tracking-[-0.015em]">Qanday işlaydi</h2>
          <p className="mt-3 max-w-[62ch] text-[17px] text-ink-soft">
            Oltita bosqiç. Radar faqat taklif beradi: har bir signalda lot raqamlari, savdo kuni va modda tanlangan sabab bor.
          </p>
        </Reveal>
        <div ref={ref} className="relative mt-16">
          <svg className="absolute left-0 right-0 top-[27px] hidden h-2 w-full lg:block" preserveAspectRatio="none" viewBox="0 0 100 2" aria-hidden>
            <defs>
              <linearGradient id="proc" x1="0" x2="1">
                <stop offset="0%" stopColor="#1f3f8f" />
                <stop offset="55%" stopColor="#0b7f7a" />
                <stop offset="100%" stopColor="#f2b631" />
              </linearGradient>
            </defs>
            <line x1="4" y1="1" x2="96" y2="1" stroke="var(--color-rule)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <motion.line x1="4" y1="1" x2="96" y2="1" stroke="url(#proc)" strokeWidth="3" vectorEffect="non-scaling-stroke" style={{ pathLength: draw }} />
          </svg>
          <ol className="grid gap-10 sm:grid-cols-2 lg:grid-cols-6 lg:gap-6">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <Reveal as="li" key={title} delay={i * 0.08} className="relative">
                <div className="relative z-10 grid size-14 place-items-center rounded-2xl bg-sheet shadow-[0_0_0_1px_var(--color-rule),0_10px_30px_-12px_rgb(31_63_143/0.35)]">
                  <Icon className="size-6 text-cobalt" aria-hidden />
                  <span className="grad-tile absolute -right-2 -top-2 grid size-6 place-items-center rounded-full text-[12px] font-semibold text-white">
                    {i + 1}
                  </span>
                </div>
                <h3 className="mt-5 text-[17px] font-semibold">{title}</h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-ink-soft">{text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- small drawings for the tools */

/** A replay timeline: alert marks and a playhead that sweeps across. */
function MiniTimeline() {
  const reduce = useReducedMotion();
  const marks = [62, 78, 150, 168, 176, 232];
  return (
    <svg viewBox="0 0 300 64" className="mt-5 h-auto w-full" aria-hidden>
      <line x1={10} x2={290} y1={34} y2={34} stroke="var(--color-rule)" strokeWidth={4} strokeLinecap="round" />
      {Array.from({ length: 15 }, (_, i) => (
        <line key={i} x1={10 + i * 20} x2={10 + i * 20} y1={42} y2={47} stroke="var(--color-rule)" strokeWidth={1.5} />
      ))}
      {marks.map((x) => (
        <circle key={x} cx={x} cy={34} r={5} fill="#d6453d" />
      ))}
      <motion.g
        initial={{ x: reduce ? 150 : 0 }}
        animate={reduce ? { x: 150 } : { x: [0, 280] }}
        transition={reduce ? { duration: 0 } : { duration: 6, ease: "linear", repeat: Infinity, repeatDelay: 0.6 }}
      >
        <line x1={10} x2={10} y1={12} y2={52} stroke="#16213b" strokeWidth={2} />
        <circle cx={10} cy={12} r={4.5} fill="#16213b" />
      </motion.g>
    </svg>
  );
}

/** Imhof screens: the spread of prices falls and the model's probability crosses the threshold. */
function MiniScreens() {
  const reduce = useReducedMotion();
  const cv = Array.from({ length: 41 }, (_, i) => {
    const drop = i < 22 ? 0 : Math.min(1, (i - 22) / 6) * 26;
    return `${i ? "L" : "M"}${10 + i * 7},${(22 + Math.sin(i * 1.3) * 5 + drop).toFixed(1)}`;
  }).join("");
  const prob = Array.from({ length: 41 }, (_, i) => {
    const up = i < 22 ? 0 : Math.min(1, (i - 22) / 7) * 38;
    return `${i ? "L" : "M"}${10 + i * 7},${(108 - up + Math.cos(i * 0.9) * 3).toFixed(1)}`;
  }).join("");
  const draw = { initial: { pathLength: reduce ? 1 : 0 }, whileInView: { pathLength: 1 }, viewport: { once: true }, transition: { duration: 1.6 } };
  return (
    <svg viewBox="0 0 300 124" className="mt-5 h-auto w-full" aria-hidden>
      <text x={10} y={10} fontSize={10.5} fill="var(--color-ink-faint)">
        Narxlar tarqoqligi (CV)
      </text>
      <motion.path d={cv} fill="none" stroke="#257de0" strokeWidth={2} strokeLinejoin="round" {...draw} />
      <text x={10} y={70} fontSize={10.5} fill="var(--color-ink-faint)">
        Kelişuv ehtimoli
      </text>
      <line x1={10} x2={290} y1={76} y2={76} stroke="#d6453d" strokeWidth={1.2} strokeDasharray="5 4" />
      <motion.path d={prob} fill="none" stroke="#16213b" strokeWidth={2} strokeLinejoin="round" {...draw} />
    </svg>
  );
}

/** Price leadership: one leader, three followers. */
function MiniLeaders() {
  const followers = [22, 62, 102];
  return (
    <svg viewBox="0 0 300 124" className="mt-5 h-auto w-full" aria-hidden>
      {followers.map((y) => {
        const len = Math.hypot(200, y - 62);
        const ux = 200 / len;
        const uy = (y - 62) / len;
        const ex = 250 - ux * 16;
        const ey = y - uy * 16;
        return (
          <g key={y}>
            <line x1={50 + ux * 16} y1={62 + uy * 16} x2={ex - ux * 9} y2={ey - uy * 9} stroke="#5b687f" strokeWidth={y === 62 ? 4 : 2.5} strokeLinecap="round" />
            <polygon
              points={`${ex},${ey} ${ex - ux * 11 - uy * 5},${ey - uy * 11 + ux * 5} ${ex - ux * 11 + uy * 5},${ey - uy * 11 - ux * 5}`}
              fill="#5b687f"
            />
            <circle cx={250} cy={y} r={14} fill="#e8eefa" stroke="#1f3f8f" strokeWidth={1.5} />
          </g>
        );
      })}
      <circle cx={50} cy={62} r={16} fill="#ffd86b" stroke="#a8620b" strokeWidth={3} />
      <text x={50} y={96} textAnchor="middle" fontSize={11} fontWeight={700} fill="#16213b">
        yetakçi
      </text>
      <text x={196} y={14} textAnchor="end" fontSize={10.5} fill="var(--color-ink-faint)">
        1–2 kunda ergaşadi
      </text>
    </svg>
  );
}

/** The investigation board: three cards tied by red strings with reasons. */
function MiniBoard() {
  const card = (x: number, y: number, title: string, sub: string) => (
    <g>
      <rect x={x} y={y} width={92} height={40} rx={7} fill="#ffffff" stroke="#d9deea" />
      <text x={x + 9} y={y + 17} fontSize={11} fontWeight={700} fill="#16213b">
        {title}
      </text>
      <text x={x + 9} y={y + 31} fontSize={9.5} fill="#6b7690">
        {sub}
      </text>
    </g>
  );
  return (
    <svg viewBox="0 0 300 130" className="mt-5 h-auto w-full" aria-hidden>
      <path d="M100,30 C140,30 160,82 196,88" fill="none" stroke="#d6453d" strokeWidth={2} />
      <path d="M100,30 C150,22 170,22 196,26" fill="none" stroke="#d6453d" strokeWidth={2} />
      <path d="M242,46 L242,68" fill="none" stroke="#d6453d" strokeWidth={2} strokeDasharray="4 3" />
      <rect x={150} y={47} width={60} height={16} rx={8} fill="#fdecea" />
      <text x={180} y={58.5} textAnchor="middle" fontSize={9.5} fontWeight={600} fill="#b8302b">
        bir manzil
      </text>
      {card(8, 10, "Signal", "Parallel narx")}
      {card(196, 6, "Sotuvçi A", "uluş 31%")}
      {card(196, 68, "Sotuvçi B", "uluş 24%")}
      <rect x={8} y={78} width={86} height={40} rx={4} fill="#fff4c2" />
      <text x={16} y={96} fontSize={10} fill="#5c4a00">
        Bir direktor?
      </text>
      <text x={16} y={109} fontSize={10} fill="#5c4a00">
        reyestrni söraş
      </text>
    </svg>
  );
}

/* ---------------------------------------------------------------- tools */

function Bento() {
  const harm = useGasHarm();
  const stats = useQuery({ queryKey: ["radar", "stats"], queryFn: api.radar.stats, staleTime: 60_000 });
  const b = stats.data?.benchmark;
  const card =
    "grad-border relative overflow-hidden rounded-[18px] bg-sheet p-7 shadow-[0_1px_0_rgb(22_33_59/0.04),0_24px_60px_-40px_rgb(22_33_59/0.5)]";
  return (
    <section id="imkoniyatlar" className="relative isolate scroll-mt-16 overflow-hidden bg-porcelain py-24 sm:py-28">
      <MeshBackdrop tone="deep" />
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <Reveal>
          <h2 className="font-serif text-[clamp(30px,3.4vw,46px)] font-semibold tracking-[-0.015em]">Inspektor uçun vositalar</h2>
          <p className="mt-3 max-w-[60ch] text-[17px] text-ink-soft">Signaldan tergov xulosasigaça hammasi bitta oynada.</p>
        </Reveal>
        <div className="mt-14 grid gap-5 md:grid-cols-6">
          <Reveal className="md:col-span-4">
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-cobalt">
                <Gavel className="size-4" aria-hidden /> Modda faktlardan tanlanadi
              </div>
              <h3 className="mt-3 text-[22px] font-semibold leading-snug">Bir xil naqş, har xil modda</h3>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-[12px] border border-rule bg-porcelain/60 p-4 text-[14.5px] leading-relaxed">
                  <p className="flex items-center gap-2">
                    <span className="rounded-full bg-carmine-50 px-2 py-0.5 text-[11.5px] font-semibold text-carmine">Yuqori</span>
                    <span className="font-semibold">Parallel narx</span>
                  </p>
                  <p className="mt-2 text-ink-soft">
                    4 mustaqil sotuvçi narxni 9–12% kötardi; ular taklif hajmining <mark className="marker text-inherit">72%</mark> ini
                    uşlab turadi.
                  </p>
                </div>
                <div className="rounded-[12px] bg-night p-4 text-white shadow-[0_20px_40px_-24px_rgb(10_20_48/0.8)]">
                  <p className="text-[12px] text-white/55">ÖRQ-850, Raqobat töğrisida</p>
                  <p className="mt-1 text-[14px] font-semibold">19-modda: ikki va undan ortiq mustaqil taraf birga harakat qildi</p>
                  <p className="mt-1 text-[14px] font-semibold">29-modda: harakat birja savdolarida</p>
                  <p className="mt-2 text-[13px] leading-relaxed text-white/65">
                    Bitta sotuvçining uluşi 40% dan oşsa, 13 va 18-modda. Bir şaxslar guruhidagi sotuvçilar bitta taraf hisoblanadi.
                  </p>
                </div>
              </div>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2" delay={0.08}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-carmine">
                <Coins className="size-4" aria-hidden /> Taxminiy zarar
              </div>
              <p className="mt-5 font-serif text-[44px] font-semibold leading-none tracking-[-0.02em] text-ink">
                {harm ? <AnimatedNumber value={bln(harm.central)} format={comma(1)} /> : "…"} <span className="text-[20px]">mlrd söm</span>
              </p>
              <p className="tnum mt-1.5 text-[13px] text-ink-faint">
                {harm ? `Suyultirilgan gaz, birinçi signal · oralıq ${comma(1)(bln(harm.low))}–${comma(1)(bln(harm.high))} mlrd` : "Suyultirilgan gaz, birinçi signal"}
              </p>
              <span className="mt-3 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11.5px] font-semibold text-amber">
                {harm?.synthetic ? "sintetik tarix · taxmin, isbot emas" : "taxmin, isbot emas"}
              </span>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
                Kartelsiz narx signal oldidagi 20 kunlik darajadan, dollar bilan birga hisoblanadi. Sintetik sinovda mediana xato 20%.
              </p>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2" delay={0.05}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-cobalt">
                <PlayCircle className="size-4" aria-hidden /> Kuzatuv
              </div>
              <MiniTimeline />
              <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
                Bir kadr bir savdo kuni. Aniq belgida tasma töxtaydi, alert sinovdagi aniqlik foizi bilan çiqadi.
              </p>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2" delay={0.1}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-turquoise">
                <Activity className="size-4" aria-hidden /> Statistik ekranlar (Imhof)
              </div>
              <MiniScreens />
              <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
                Şveytsariya raqobat organi tajribasidagi usul: kelişuvda narxlar tarqoqligi kamayadi. Kiçik model ehtimolni beradi.
              </p>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2" delay={0.15}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-amber">
                <Network className="size-4" aria-hidden /> Kim kimga ergaşadi
              </div>
              <MiniLeaders />
              <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
                Yetakçi narxni özgartiradi, boşqalar qayta-qayta ergaşadi. Har bir bağlaniş tasodif bilan soliştiriladi.
              </p>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-3" delay={0.05}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-carmine">
                <FolderSearch className="size-4" aria-hidden /> Tergov stoli
              </div>
              <MiniBoard />
              <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
                Bozor, sotuvçi, signal va moddalar taxtada; inspektor sabab yozilgan qizil ip tortadi, xulosa DOCX bölib çiqadi.
              </p>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-3" delay={0.1}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-cobalt">
                <ScanSearch className="size-4" aria-hidden /> Natija ölçanadi
              </div>
              <h3 className="mt-3 text-[20px] font-semibold leading-snug">30 ta sintetik dunyo, ekilgan kartellar va begunoh hodisalar</h3>
              <div className="mt-5 space-y-4">
                {(
                  [
                    ["Aniqlik", b?.precision_mean],
                    ["Töliqlik", b?.recall_mean],
                  ] as const
                ).map(([label, v]) => (
                  <div key={label}>
                    <div className="flex justify-between text-[14px]">
                      <span className="text-ink-soft">{label}</span>
                      <span className="font-semibold">{percent(v)}</span>
                    </div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-porcelain">
                      <motion.div
                        className="grad-tile h-full rounded-full"
                        initial={{ width: 0 }}
                        whileInView={{ width: `${(v ?? 0) * 100}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-3 text-[13.5px]">
                <div className="rounded-[10px] bg-porcelain/70 px-3 py-2">
                  <dt className="text-ink-faint">Begunoh hodisada soxta signal</dt>
                  <dd className="tnum text-[18px] font-semibold">{b ? b.fp_innocent_total : "…"}</dd>
                </div>
                <div className="rounded-[10px] bg-porcelain/70 px-3 py-2">
                  <dt className="text-ink-faint">Aniqlaş keçikişi, mediana</dt>
                  <dd className="tnum text-[18px] font-semibold">{b?.median_delay_days != null ? `${comma(1)(b.median_delay_days)} kun` : "…"}</dd>
                </div>
              </dl>
              <p className="mt-3 text-[12.5px] leading-relaxed text-ink-faint">Dunyoni biz yasaganmiz: haqiqiy bozorda aniqlik past bölişi mumkin.</p>
            </SpotlightCard>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- honest limits */

function Limits() {
  return (
    <section id="halollik" className="relative isolate scroll-mt-16 overflow-hidden bg-sheet py-24 sm:py-28">
      <span className="corner-glow corner-glow-a" aria-hidden />
      <span className="corner-glow corner-glow-b" aria-hidden />
      <Girih color="#1f3f8f" opacity={0.04} className="-z-10 [mask-image:radial-gradient(80%_70%_at_50%_30%,#000,transparent_75%)]" />
      <Grain />
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <Reveal>
          <h2 className="font-serif text-[clamp(30px,3.4vw,46px)] font-semibold tracking-[-0.015em]">Halol çeklovlar</h2>
          <p className="mt-3 max-w-[62ch] text-[17px] text-ink-soft">
            Radar isbot bermaydi, u tekşiriş uçun asos beradi. Nimani bilmasligimiz ham şu yerda yozilgan.
          </p>
        </Reveal>
        <ul className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LIMITS.map(([name, text], i) => (
            <Reveal as="li" key={name} delay={i * 0.05}>
              <div className="group relative h-full overflow-hidden rounded-[14px] border border-rule bg-sheet p-5 transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-24px_rgb(31_63_143/0.45)]">
                <span
                  className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-cobalt to-turquoise transition-transform duration-500 group-hover:scale-x-100"
                  aria-hidden
                />
                <p className="flex items-center gap-2 text-[16px] font-semibold">
                  <ShieldAlert className="size-4 shrink-0 text-amber" aria-hidden />
                  {name}
                </p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ink-soft">{text}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- cta + footer */

const Scene3D = lazy(() => import("../components/bg/Scene3D"));

function Cta() {
  // the two 3D objects load only when the reader scrolls near them
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  return (
    <section ref={ref} className="relative overflow-hidden bg-night py-28 text-white">
      <Aurora />
      <Girih opacity={0.06} />
      <NightFloor className="opacity-80" />
      <Grain className="grain-dark" />
      {/* the path in two objects: the market's prices on the left, the inspector's seal on the right */}
      <Suspense fallback={null}>
        {near && (
          <>
            <Scene3D kind="chart" className="pointer-events-none absolute left-[2%] top-1/2 hidden size-[360px] -translate-y-1/2 opacity-90 lg:block" />
            <Scene3D kind="seal" className="pointer-events-none absolute right-[2%] top-1/2 hidden size-[380px] -translate-y-1/2 lg:block" />
          </>
        )}
      </Suspense>
      <div className="relative mx-auto max-w-[1240px] px-5 text-center sm:px-8">
        <Reveal>
          <h2 className="mx-auto max-w-[20ch] font-serif text-[clamp(32px,4vw,54px)] font-semibold leading-[1.08] tracking-[-0.015em]">
            Radarni hozir oçing
          </h2>
          <BrushStroke className="mx-auto mt-2 h-5 w-64" delay={0.3} />
          <p className="mx-auto mt-5 max-w-[54ch] text-[17px] text-white/70">
            Signal tekşiriş uçun asos, isbot emas. Yakuniy qaror doim inspektorda.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link
              to="/radar"
              className="btn-shine inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-saffron to-saffron-deep px-7 text-[15.5px] font-semibold text-night shadow-[0_12px_40px_-10px_rgb(255_216_107/0.7)] transition-transform hover:scale-[1.03]"
            >
              <RadarIcon className="size-4" aria-hidden /> Radarni oçiş
            </Link>
            <Link
              to="/tergov"
              className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-6 text-[15px] font-medium text-white/90 transition-colors hover:border-white/50 hover:bg-white/5"
            >
              <FolderSearch className="size-4" aria-hidden /> Tergov stoli
            </Link>
            <a
              href="/api/docs/"
              className="inline-flex h-12 items-center rounded-full border border-white/20 px-6 text-[15px] font-medium text-white/90 transition-colors hover:border-white/50 hover:bg-white/5"
            >
              API hujjatlari
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-night text-white/55">
      <div className="tile-stripe h-[3px]" aria-hidden />
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13.5px] sm:px-8">
        <div className="flex items-center gap-2.5 text-white/80">
          <Logo className="size-7" title={BRAND} />
          <span className="font-semibold">{BRAND}</span>
          <span className="text-white/45">· New-Era jamoasi</span>
        </div>
        <p>Raqobat qömitasi xakatoni 2026, 3-trek</p>
      </div>
    </footer>
  );
}

export function LandingPage() {
  useEffect(() => {
    document.title = `${BRAND}: birjada kartellarni erta aniqlaş`;
  }, []);
  return (
    <div className="bg-night">
      <Nav />
      <Hero />
      <Why />
      <Process />
      <Bento />
      <Limits />
      <Cta />
      <Footer />
    </div>
  );
}
