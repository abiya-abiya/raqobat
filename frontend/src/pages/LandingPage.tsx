import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import {
  BookOpenCheck,
  FileCheck2,
  FileText,
  GitCompareArrows,
  Globe,
  Languages,
  Radar as RadarIcon,
  Scale,
  ScanSearch,
  Scissors,
  Sparkles,
} from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Aurora, AnimatedNumber, BrushStroke, Girih, Marquee, ProgressRing, Reveal, SpotlightCard } from "../components/fx";
import { DotField, Grain, MeshBackdrop, NightFloor } from "../components/bg/Backdrop";
import { useNear } from "../components/bg/useLater";
import { LegalTrace } from "../components/landing/LegalTrace";
import { Logo } from "../components/Logo";
import { api } from "../lib/api";
import { percent } from "../lib/format";
import { ALPHABET_DEMO } from "../lib/samples";

const LAWS = [
  "Raqobat töğrisida, 18-modda. Ustun mavqeni suiisteʼmol qilişni taqiqlaş",
  "Isteʼmolçilar huquqlari, 21-modda. Huquqni çeklovçi şartlar haqiqiy emas",
  "Elektron tijorat, 16-modda. Ofertaga doir talablar",
  "Şaxsga doir maʼlumotlar, 21-modda. Rozilik beriş va uni qaytarib oliş",
  "Raqobat töğrisida, 14-modda. Ustun muzokara kuçi",
  "Elektron tijorat, 27-modda. Tölangan mablağlarni qaytariş",
  "Reklama töğrisida, 31-modda. Internetdagi reklama",
  "Şaxsga doir maʼlumotlar, 15-modda. Transçegaraviy uzatiş",
  "Raqobat töğrisida, 32-modda. Axborot oliş huquqi",
  "Isteʼmolçilar huquqlari, 28¹-modda. Axborot tizimlari orqali savdo",
];

const STEPS = [
  { icon: Globe, title: "Yiğiş", text: "Oferta saytdan yuklanadi yoki inspektor faylni yuklaydi." },
  { icon: GitCompareArrows, title: "Versiya", text: "Har kuni tekşiriladi: özgariş va 15 kun qoidasi." },
  { icon: Scissors, title: "Böliş", text: "Matn alohida bandlarga ajratiladi." },
  { icon: ScanSearch, title: "Qonun qidiriş", text: "Har bir bandga mos moddalar topiladi." },
  { icon: Sparkles, title: "AI tahlil", text: "Haiku saralaydi, Sonnet baholaydi va asoslaydi." },
  { icon: FileCheck2, title: "Körsatma", text: "Inspektor tasdiqlaydi, DOCX loyiha tayyor." },
];

const CATEGORIES = {
  consumer: [
    ["Şartlarni bir tomonlama özgartiriş", "Narx yoki şart roziliksiz, xabarsiz özgaradi."],
    ["Javobgarlikdan voz keçiş", "Zarar va nuqson uçun javobgarlik olib taşlanadi."],
    ["Pulni qaytarişni çeklaş", "Qaytariş va almaştiriş qonundagidan tor."],
    ["Nizoni bir tomonlama hal qiliş", "Sud faqat kompaniya tanlagan joyda."],
    ["Majburiy rozilik", "Şaxsiy maʼlumot xizmat şarti sifatida olinadi."],
    ["Avtomatik uzaytiriş", "Obuna va tölov roziliksiz davom etadi."],
  ],
  seller: [
    ["Eksklyuzivlik", "Boşqa maydonçada sotiş taqiqlanadi."],
    ["Narx pariteti", "Boşqa joyda arzonroq sotiş mumkin emas."],
    ["Sababsiz bloklaş", "Akkaunt yoki tovar izohsiz öçiriladi."],
    ["Ogohlantirişsiz komissiya", "Tarif 15 kundan kam muddatda özgaradi."],
    ["Tölovni keçiktiriş", "Pul uzoq vaqt yoki muddatsiz uşlab qolinadi."],
    ["Öz tovarini ustun qöyiş", "Platforma öz tovarini oldinga suradi."],
  ],
};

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
        <Link to="/" className="flex items-center gap-2.5 text-white" aria-label="Ziyrak AI">
          <Logo className="size-9" />
          <span className="text-[17px] font-semibold">Ziyrak AI</span>
        </Link>
        <nav className="hidden items-center gap-7 text-[14.5px] text-white/70 md:flex" aria-label="Sahifa bölimlari">
          <a href="#jarayon" className="transition-colors hover:text-white">
            Qanday işlaydi
          </a>
          <a href="#imkoniyatlar" className="transition-colors hover:text-white">
            Imkoniyatlar
          </a>
          <a href="#toifalar" className="transition-colors hover:text-white">
            Toifalar
          </a>
        </nav>
        <Link
          to="/radar"
          className="btn-shine ml-auto inline-flex h-10 items-center rounded-full bg-white px-5 text-[14.5px] font-semibold text-night transition-transform hover:scale-[1.03]"
        >
          Demoni oçiş
        </Link>
      </div>
    </header>
  );
}

/* ---------------------------------------------------------------- hero */

function Hero() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 120]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, reduce ? 1 : 0.2]);
  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: 60_000 });

  return (
    <section ref={ref} className="relative overflow-hidden bg-night pb-24 pt-32 text-white sm:pt-36">
      <Aurora />
      <Girih opacity={0.07} />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-night" aria-hidden />
      <div className="relative mx-auto grid max-w-[1240px] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.12fr_0.88fr]">
        <motion.div style={{ y, opacity: fade }}>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[13px] text-white/75"
          >
            <span className="size-1.5 rounded-full bg-glow-turquoise shadow-[0_0_12px_2px_rgb(34_184_173/0.8)]" aria-hidden />
            Raqobat qömitasi xakatoni, 5-trek: raqamli bozorlar
          </motion.p>
          <h1 className="mt-7 font-serif text-[clamp(36px,4.3vw,62px)] font-semibold leading-[1.06] tracking-[-0.02em] [font-variation-settings:'opsz'_72]">
            <motion.span
              className="block"
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
            >
              Ofertani Ziyrak öqiydi.
            </motion.span>
            <motion.span
              className="grad-text block pb-1"
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
            >
              Qarorni inspektor qabul qiladi.
            </motion.span>
          </h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.5 }}
            className="mt-6 max-w-[56ch] text-[17px] leading-relaxed text-white/70"
          >
            Marketpleys, telekom va bank şartnomalari bandlarga ajratiladi, har bir band beşta qonun bilan soliştiriladi.
            Adolatsiz band, buzilgan modda va körsatma loyihasi bir neça daqiqada tayyor böladi.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.65 }}
            className="mt-9 flex flex-wrap items-center gap-3"
          >
            <Link
              to="/radar"
              className="btn-shine inline-flex h-12 items-center rounded-full bg-gradient-to-r from-saffron to-saffron-deep px-7 text-[15.5px] font-semibold text-night shadow-[0_12px_40px_-10px_rgb(255_216_107/0.7)] transition-transform hover:scale-[1.03]"
            >
              Demoni oçiş
            </Link>
            <a
              href="#jarayon"
              className="inline-flex h-12 items-center rounded-full border border-white/20 px-6 text-[15px] font-medium text-white/90 transition-colors hover:border-white/50 hover:bg-white/5"
            >
              Qanday işlaydi
            </a>
          </motion.div>
          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.85 }}
            className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-[14px] text-white/60"
          >
            <li>
              <span className="mr-1.5 text-[20px] font-semibold text-white">5</span>qonun
            </li>
            <li>
              <span className="mr-1.5 text-[20px] font-semibold text-white">{meta.data?.n_articles ?? 205}</span>modda
            </li>
            <li>
              <span className="mr-1.5 text-[20px] font-semibold text-white">12</span>toifa
            </li>
            <li>
              <span className="mr-1.5 text-[20px] font-semibold text-white">2</span>til: özbek va rus
            </li>
          </motion.ul>
        </motion.div>
        <motion.div
          className="hidden sm:block"
          initial={{ opacity: 0, y: 40, rotate: 1.5 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
        >
          <LegalTrace />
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
              {l}
            </span>
          ))}
        </Marquee>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- why */

function Why() {
  const items: [number, string, string][] = [
    [45, "kamçilik", "2026-yil martida Qömita marketpleys ofertalaridan qölda topgan."],
    [15, "kun", "Ustun mavqedagi platforma şartlar özgarişini şunça oldin eʼlon qilişi şart."],
    [205, "modda", "lex.uz dagi rasmiy matn: raqobat, isteʼmolçi, elektron tijorat, reklama, şaxsiy maʼlumot."],
    [12, "toifa", "Isteʼmolçi va sotuvçi uçun adolatsiz band turlari."],
  ];
  return (
    <section className="relative isolate overflow-hidden bg-porcelain py-24 sm:py-28">
      <MeshBackdrop />
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <Reveal>
          <h2 className="max-w-[22ch] font-serif text-[clamp(30px,3.4vw,46px)] font-semibold leading-[1.1] tracking-[-0.015em]">
            Platformalar şartlari uzun, tez özgaradi va ularni heç kim öqimaydi.
          </h2>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="mt-5 max-w-[62ch] text-[17px] leading-relaxed text-ink-soft">
            Inspektorlar bu işni hozir qölda qiladi. Ziyrak AI har bir bandni öqiydi, şubhalilarini moddasi bilan körsatadi va
            inspektor vaqtini qarorga qoldiradi.
          </p>
        </Reveal>
        <div className="relative mt-14 grid gap-px overflow-hidden rounded-[18px] bg-rule sm:grid-cols-2 lg:grid-cols-4">
          {items.map(([n, unit, text], i) => (
            <Reveal key={unit} delay={i * 0.08} className="bg-sheet p-7">
              <div className="flex items-baseline gap-2">
                <AnimatedNumber value={n} className="font-serif text-[56px] font-semibold leading-none tracking-[-0.03em] text-ink" />
                <span className="text-[17px] font-medium text-ink-soft">{unit}</span>
              </div>
              <BrushStroke className="-mt-1 h-4 w-28" color={i === 0 ? "#ff8a7e" : "var(--color-saffron)"} delay={0.2 + i * 0.1} variant={(i % 2) as 0 | 1} />
              <p className="mt-3 text-[14.5px] leading-relaxed text-ink-soft">{text}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- market radar */

/** Decorative: six sellers' prices that drift apart, then rise together inside a signal window. */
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
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.6, delay: k * 0.08, ease: [0.16, 1, 0.3, 1] }}
        />
      ))}
    </svg>
  );
}

function RadarSection() {
  const facts: [string, string][] = [
    ["Butun birja", "Har bir lot va bitim, nomaʼlum tovar ham avtomatik bozorga ajratiladi."],
    ["5 ta ekran", "Parallel narx, narx qotişi, hajmni uşlab qoliş, ustun mavqe narxi, çakana asimmetriya."],
    ["10, 11, 18, 19, 29, 32", "Har signal Raqobat töğrisidagi qonun moddasi bilan, dalillari va grafigi bilan."],
  ];
  return (
    <section id="radar" className="relative isolate scroll-mt-16 overflow-hidden bg-night py-24 text-white sm:py-28">
      <Aurora className="opacity-60" />
      <NightFloor className="opacity-50" />
      <div className="relative mx-auto grid max-w-[1240px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <Reveal>
            <p className="text-[14px] font-semibold text-saffron">Yangi: Bozor radari</p>
            <h2 className="mt-2 max-w-[20ch] font-serif text-[clamp(30px,3.4vw,46px)] font-semibold leading-[1.1] tracking-[-0.015em]">
              Kartel birjada iz qoldiradi. Radar uni har kuni qidiradi.
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-5 max-w-[58ch] text-[17px] leading-relaxed text-white/70">
              Sotuvçilar narxni birga kötarsa, hajmni uşlab qolsa yoki ulgurji narx tuşganda çakana tuşmasa, radar signal beradi. Inspektor
              grafikda dalilni köradi, iş stolida sotuvçilar va aloqador şaxslarni bağlaydi, hisobotni DOCX yoki PDF qilib oladi.
            </p>
          </Reveal>
          <ul className="mt-8 grid gap-5 sm:grid-cols-3">
            {facts.map(([title, text], i) => (
              <Reveal as="li" key={title} delay={0.15 + i * 0.08}>
                <p className="text-[17px] font-semibold text-white">{title}</p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-white/60">{text}</p>
              </Reveal>
            ))}
          </ul>
          <Reveal delay={0.35}>
            <Link
              to="/radar"
              className="btn-shine mt-9 inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-saffron to-saffron-deep px-6 text-[15px] font-semibold text-night"
            >
              <RadarIcon className="size-4" aria-hidden /> Radarni oçiş
            </Link>
          </Reveal>
        </div>
        <Reveal delay={0.1} className="rounded-[20px] bg-white/[0.04] p-6 ring-1 ring-white/10 backdrop-blur">
          <RadarArt />
          <p className="mt-3 text-[12.5px] text-white/50">Namuna: tört sotuvçi bir oyna içida narxni birga kötaradi, qolganlari kötarmaydi.</p>
        </Reveal>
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
          <p className="mt-3 max-w-[60ch] text-[17px] text-ink-soft">
            Oltita bosqiç. AI faqat taklif beradi, har bir topilmada band iqtibosi va modda matni bor.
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
            <motion.line
              x1="4"
              y1="1"
              x2="96"
              y2="1"
              stroke="url(#proc)"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
              style={{ pathLength: draw }}
            />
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

/* ---------------------------------------------------------------- widgets */

function AlphabetMorph() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [converted, setConverted] = useState(reduce ?? false);
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => {
      if (!converted) setConverted(true);
      else {
        setConverted(false);
        setI((x) => (x + 1) % ALPHABET_DEMO.length);
      }
    }, converted ? 1800 : 1100);
    return () => clearTimeout(t);
  }, [converted, reduce]);
  const [oldW, newW] = ALPHABET_DEMO[i];
  return (
    <div className="mt-6 flex h-16 items-center gap-4">
      <motion.span
        key={`o${i}`}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: converted ? 0.35 : 1, y: 0 }}
        className={clsx("font-serif text-[24px]", converted && "line-through decoration-carmine/60")}
      >
        {oldW}
      </motion.span>
      <motion.span
        key={`n${i}-${converted}`}
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: converted ? 1 : 0, x: 0 }}
        transition={{ duration: 0.45 }}
        className="relative font-serif text-[28px] font-semibold text-turquoise"
      >
        {newW}
      </motion.span>
    </div>
  );
}

function Bento() {
  const stats = useQuery({ queryKey: ["stats"], queryFn: api.stats, staleTime: 30_000 });
  const base = stats.data?.benchmark?.baseline;
  const llm = stats.data?.benchmark?.llm;
  const shown = llm ?? base;
  const card =
    "grad-border relative overflow-hidden rounded-[18px] bg-sheet p-7 shadow-[0_1px_0_rgb(22_33_59/0.04),0_24px_60px_-40px_rgb(22_33_59/0.5)]";
  return (
    <section id="imkoniyatlar" className="relative isolate scroll-mt-16 overflow-hidden bg-porcelain py-24 sm:py-28">
      <MeshBackdrop tone="deep" />
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <Reveal>
          <h2 className="font-serif text-[clamp(30px,3.4vw,46px)] font-semibold tracking-[-0.015em]">Inspektor uçun vositalar</h2>
          <p className="mt-3 max-w-[60ch] text-[17px] text-ink-soft">Topilmadan körsatmagaça hammasi bitta oynada.</p>
        </Reveal>
        <div className="mt-14 grid gap-5 md:grid-cols-6">
          <Reveal className="md:col-span-4">
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-cobalt">
                <BookOpenCheck className="size-4" aria-hidden /> Har bir topilma manbali
              </div>
              <h3 className="mt-3 text-[22px] font-semibold leading-snug">Band, modda va asos yonma-yon</h3>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-[12px] border border-rule bg-porcelain/60 p-4 font-serif text-[14.5px] leading-relaxed">
                  <span className="text-ink-faint">5.2. </span>
                  Platforma komissiya miqdorini{" "}
                  <mark className="marker text-inherit">bir tomonlama özgartiriş huquqiga ega</mark>.
                </div>
                <div className="rounded-[12px] bg-night p-4 text-white shadow-[0_20px_40px_-24px_rgb(10_20_48/0.8)]">
                  <p className="text-[12px] text-white/55">ÖRQ-850, Raqobat töğrisida</p>
                  <p className="mt-1 text-[14px] font-semibold">18-modda. Ustun mavqeni suiisteʼmol qilişni taqiqlaş</p>
                  <p className="mt-2 font-serif text-[13px] leading-relaxed text-white/70">
                    …isteʼmolçilarning, boşqa xöjalik yurituvçi subyektlarning huquqlarini kamsitişga olib keladigan harakatlar
                    taqiqlanadi…
                  </p>
                </div>
              </div>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2" delay={0.08}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-carmine">
                <GitCompareArrows className="size-4" aria-hidden /> 15 kun qoidasi
              </div>
              <div className="mt-5 flex items-center gap-5">
                <ProgressRing value={10} max={15} size={96} stroke={9} tone="carmine" className="text-carmine">
                  <span className="text-center leading-none">
                    <span className="block text-[26px] font-semibold text-carmine">10</span>
                    <span className="text-[11.5px] text-ink-soft">15 dan</span>
                  </span>
                </ProgressRing>
                <p className="text-[14.5px] leading-relaxed text-ink-soft">
                  Yangi tahrir 20.11 da çiqdi, 30.11 dan amal qiladi. Tizim buzilişni özi belgilaydi.
                </p>
              </div>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2" delay={0.05}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-amber">
                <GitCompareArrows className="size-4" aria-hidden /> Tahrirlar farqi
              </div>
              <p className="mt-5 font-serif text-[17px] leading-relaxed">
                komissiya <span className="rounded bg-carmine-50 px-1 text-carmine line-through decoration-carmine/50">10%</span>{" "}
                <span className="rounded bg-turquoise-50 px-1 font-semibold text-turquoise">15%</span>
              </p>
              <p className="mt-2 font-serif text-[17px] leading-relaxed">
                tölov <span className="rounded bg-carmine-50 px-1 text-carmine line-through decoration-carmine/50">oy oxirida</span>{" "}
                <span className="rounded bg-turquoise-50 px-1 font-semibold text-turquoise">60 kun içida</span>
              </p>
              <p className="mt-4 text-[14px] text-ink-soft">Har bir özgariş band darajasida, söz böyiça.</p>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2" delay={0.1}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-cobalt">
                <FileText className="size-4" aria-hidden /> Körsatma bir tugmada
              </div>
              <div className="relative mx-auto mt-5 h-36 w-28 rotate-[-4deg] rounded-[6px] border border-rule bg-sheet p-3 shadow-[0_18px_40px_-20px_rgb(22_33_59/0.5)]">
                <div className="h-1.5 w-12 rounded bg-ink/70" />
                <div className="mt-2 space-y-1.5">
                  {[90, 70, 85, 60, 75].map((w, k) => (
                    <div key={k} className="h-1 rounded bg-rule" style={{ width: `${w}%` }} />
                  ))}
                </div>
                <div className="grad-tile absolute -bottom-3 -right-4 rounded-md px-2 py-1 text-[11px] font-bold text-white">DOCX</div>
              </div>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2" delay={0.15}>
            <SpotlightCard className={clsx(card, "h-full")}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-turquoise">
                <Languages className="size-4" aria-hidden /> 2026 alifbosi
              </div>
              <AlphabetMorph />
              <p className="text-[14px] text-ink-soft">Barça tekst yangi alifboda. Rus va kirill matnlar özgarmaydi.</p>
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-6" delay={0.05}>
            <SpotlightCard className={clsx(card, "grid gap-8 md:grid-cols-[1fr_1.4fr] md:items-center")}>
              <div>
                <div className="flex items-center gap-2 text-[13.5px] font-medium text-cobalt">
                  <Sparkles className="size-4" aria-hidden /> Natija ölçanadi
                </div>
                <h3 className="mt-3 text-[22px] font-semibold leading-snug">200 ta belgilangan band ustida benchmark</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-ink-soft">
                  {llm
                    ? "Claude natijasi kalit söz usuli bilan soliştirildi."
                    : "Hozirça kalit söz bazaviy usuli ölçangan. Claude natijasi API kaliti ulanganda qöşiladi."}
                </p>
              </div>
              <div className="space-y-4">
                {(
                  [
                    ["Aniqlik", shown?.precision],
                    ["Töliqlik", shown?.recall],
                    ["F1", shown?.f1],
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
            </SpotlightCard>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- taxonomy */

function Taxonomy() {
  const group = (title: string, items: string[][], tone: string, delay: number) => (
    <Reveal delay={delay}>
      <h3 className="text-[15px] font-semibold text-ink-soft">{title}</h3>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(([name, text]) => (
          <li
            key={name}
            className="group relative overflow-hidden rounded-[14px] border border-rule bg-sheet p-5 transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-24px_rgb(31_63_143/0.45)]"
          >
            <span className={clsx("absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 transition-transform duration-500 group-hover:scale-x-100", tone)} aria-hidden />
            <p className="text-[16px] font-semibold">{name}</p>
            <p className="mt-1 text-[14px] text-ink-soft">{text}</p>
          </li>
        ))}
      </ul>
    </Reveal>
  );
  return (
    <section id="toifalar" className="relative isolate scroll-mt-16 overflow-hidden bg-sheet py-24 sm:py-28">
      <span className="corner-glow corner-glow-a" aria-hidden />
      <span className="corner-glow corner-glow-b" aria-hidden />
      <Girih color="#1f3f8f" opacity={0.04} className="-z-10 [mask-image:radial-gradient(80%_70%_at_50%_30%,#000,transparent_75%)]" />
      <Grain />
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <Reveal>
          <h2 className="font-serif text-[clamp(30px,3.4vw,46px)] font-semibold tracking-[-0.015em]">12 toifa, qatʼiy röyxat</h2>
          <p className="mt-3 max-w-[60ch] text-[17px] text-ink-soft">
            AI faqat şu toifalardan tanlaydi. Röyxatdan taşqari javob yoki topilmagan modda tizimda kirmaydi.
          </p>
        </Reveal>
        <div className="mt-12 space-y-12">
          {group("Isteʼmolçi uçun", CATEGORIES.consumer, "bg-gradient-to-r from-cobalt to-turquoise", 0)}
          {group("Sotuvçi uçun", CATEGORIES.seller, "bg-gradient-to-r from-turquoise to-saffron-deep", 0.05)}
        </div>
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
      {/* the path in two objects: a collection of laws on the left, the inspector's seal on the right */}
      <Suspense fallback={null}>
        {near && (
          <>
            <Scene3D kind="network" className="pointer-events-none absolute left-[2%] top-1/2 hidden size-[360px] -translate-y-1/2 opacity-90 lg:block" />
            <Scene3D kind="seal" className="pointer-events-none absolute right-[2%] top-1/2 hidden size-[380px] -translate-y-1/2 lg:block" />
          </>
        )}
      </Suspense>
      <div className="relative mx-auto max-w-[1240px] px-5 text-center sm:px-8">
        <Reveal>
          <h2 className="mx-auto max-w-[20ch] font-serif text-[clamp(32px,4vw,54px)] font-semibold leading-[1.08] tracking-[-0.015em]">
            Birinçi ofertani hozir tekşiring
          </h2>
          <BrushStroke className="mx-auto mt-2 h-5 w-64" delay={0.3} />
          <p className="mx-auto mt-5 max-w-[52ch] text-[17px] text-white/70">
            Havolani kiriting yoki PDF, DOCX faylni yuklang. API kaliti bölmasa, tizim bepul kalit söz rejimida işlaydi.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link
              to="/radar"
              className="btn-shine inline-flex h-12 items-center rounded-full bg-gradient-to-r from-saffron to-saffron-deep px-7 text-[15.5px] font-semibold text-night shadow-[0_12px_40px_-10px_rgb(255_216_107/0.7)] transition-transform hover:scale-[1.03]"
            >
              Demoni oçiş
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
          <Logo className="size-7" />
          Ziyrak AI jamoasi
        </div>
        <p>Raqobat qömitasi xakatoni 2026, 5-trek</p>
      </div>
    </footer>
  );
}

export function LandingPage() {
  useEffect(() => {
    document.title = "Ziyrak AI: ofertalarni qonun bilan tekşiriş";
  }, []);
  return (
    <div className="bg-night">
      <Nav />
      <Hero />
      <Why />
      <RadarSection />
      <Process />
      <Bento />
      <Taxonomy />
      <Cta />
      <Footer />
    </div>
  );
}
