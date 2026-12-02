/* "Qonuniy iz" (legal trace): the pitch in one picture.
   An offer splits into clauses, unfair clauses are tied by red strings to the
   articles they break, the inspector stamps the decision and the directive lights up. */
import clsx from "clsx";
import { FileCheck2, FileText, Scale } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

const W = 560;
const H = 500;

const CLAUSES = [
  { id: "c1", n: "3.2", label: "Eksklyuzivlik", y: 62, sev: "high", law: "l1" },
  { id: "c2", n: "3.3", label: "Narx pariteti", y: 162, sev: "high", law: "l1" },
  { id: "c3", n: "5.2", label: "Komissiya özgarişi", y: 262, sev: "medium", law: "l1" },
  { id: "c4", n: "7.2", label: "Javobgarlikdan voz keçiş", y: 362, sev: "medium", law: "l2" },
] as const;
const LAWS = [
  { id: "l1", title: "Raqobat töğrisida", art: "18-modda", sub: "Ustun mavqeni suiisteʼmol qiliş", y: 96 },
  { id: "l2", title: "Isteʼmolçilar huquqlari", art: "21-modda", sub: "Huquqni çeklovçi şartlar haqiqiy emas", y: 286 },
] as const;

const OFFER = { x: 0, w: 150, y: 212 };
const CLAUSE_X = 205;
const CLAUSE_W = 140;
const LAW_X = 420;
const DOC = { x: 196, y: 462 };

// phases: 0 nodes, 1 branches, 2 scanning, 3 red strings, 4 verdict, then hold
const PHASES = [900, 1000, 900, 2200, 3600];

const lawById = Object.fromEntries(LAWS.map((l) => [l.id, l]));

function curve(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

export function LegalTrace() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(reduce ? 4 : 0);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => {
      if (phase < PHASES.length - 1) setPhase(phase + 1);
      else {
        setPhase(0);
        setCycle((c) => c + 1);
      }
    }, PHASES[phase]);
    return () => clearTimeout(t);
  }, [phase, reduce]);

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div className="relative" aria-label="Qonuniy iz: band qonun moddasigaça kuzatiladi">
      <div className="mb-4 flex items-center gap-2 text-[13px] text-white/65">
        <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-white/80">Qonuniy iz</span>
        har bir xulosa band iqtibosidan moddagaça kuzatiladi
      </div>
      <div key={cycle} className="relative aspect-[56/50] w-full select-none">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <defs>
            <filter id="lt-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" />
            </filter>
          </defs>
          {/* branches: offer -> clauses */}
          {CLAUSES.map((c, i) => (
            <motion.path
              key={c.id}
              d={curve(OFFER.x + OFFER.w, OFFER.y + 38, CLAUSE_X, c.y + 22)}
              fill="none"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth="1.3"
              initial={{ pathLength: reduce ? 1 : 0 }}
              animate={{ pathLength: phase >= 1 ? 1 : 0 }}
              transition={{ duration: 0.7, delay: i * 0.08 }}
            />
          ))}
          {/* red strings: clause -> article */}
          {CLAUSES.map((c, i) => {
            const law = lawById[c.law];
            const d = curve(CLAUSE_X + CLAUSE_W, c.y + 22, LAW_X, law.y + 34);
            const color = c.sev === "high" ? "#ff6b5e" : "#f5a623";
            return (
              <g key={`s-${c.id}`}>
                <motion.path
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeWidth="7"
                  strokeOpacity="0.35"
                  filter="url(#lt-glow)"
                  initial={{ pathLength: reduce ? 1 : 0 }}
                  animate={{ pathLength: phase >= 3 ? 1 : 0 }}
                  transition={{ duration: 0.55, delay: i * 0.45 }}
                />
                <motion.path
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  initial={{ pathLength: reduce ? 1 : 0 }}
                  animate={{ pathLength: phase >= 3 ? 1 : 0 }}
                  transition={{ duration: 0.55, delay: i * 0.45 }}
                />
                {phase >= 4 && !reduce && (
                  <circle r="3.5" fill="#fff">
                    <animateMotion dur={`${1.6 + i * 0.25}s`} repeatCount="indefinite" path={d} />
                  </circle>
                )}
              </g>
            );
          })}
          {/* articles -> directive */}
          {LAWS.map((l, i) => (
            <motion.path
              key={`d-${l.id}`}
              d={`M${LAW_X + 70} ${l.y + 70} C ${LAW_X + 70} ${l.y + 160}, ${DOC.x + 150} ${DOC.y - 40}, ${DOC.x + 100} ${DOC.y}`}
              fill="none"
              stroke="#22b8ad"
              strokeWidth="1.8"
              strokeDasharray="5 6"
              initial={{ pathLength: reduce ? 1 : 0, opacity: reduce ? 1 : 0 }}
              animate={{ pathLength: phase >= 4 ? 1 : 0, opacity: phase >= 4 ? 1 : 0 }}
              transition={{ duration: 0.8, delay: 0.5 + i * 0.2 }}
            />
          ))}
        </svg>

        {/* offer */}
        <motion.div
          className="absolute rounded-[12px] bg-white p-3.5 text-ink shadow-[0_24px_50px_-20px_rgb(0_0_0/0.7)]"
          style={{ left: pct(OFFER.x, W), top: pct(OFFER.y, H), width: pct(OFFER.w, W) }}
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
        >
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-faint">
            <FileText className="size-3.5" aria-hidden /> Oferta
          </p>
          <p className="mt-1 text-[13.5px] font-semibold leading-tight">Sotuvçilar uçun oferta</p>
          <p className="mt-1 text-[11.5px] text-ink-soft">41 band tekşirildi</p>
        </motion.div>

        {/* clauses */}
        {CLAUSES.map((c, i) => {
          const lit = phase >= 3;
          return (
            <motion.div
              key={c.id}
              className={clsx(
                "absolute flex h-[44px] items-center gap-2 rounded-[10px] border px-2.5 text-[12px] transition-colors duration-500",
                lit ? "border-white/25 bg-[#fffdf6] text-ink" : "border-white/15 bg-white/10 text-white/85",
              )}
              style={{ left: pct(CLAUSE_X, W), top: pct(c.y, H), width: pct(CLAUSE_W, W) }}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: phase >= 1 ? 1 : 0, scale: phase >= 1 ? 1 : 0.9 }}
              transition={{ duration: 0.45, delay: 0.2 + i * 0.08 }}
            >
              <span className={clsx("h-6 w-1 shrink-0 rounded-full", c.sev === "high" ? "bg-carmine" : "bg-amber-bar")} aria-hidden />
              <span className="min-w-0 leading-tight">
                <span className={clsx("block text-[10.5px]", lit ? "text-ink-faint" : "text-white/55")}>{c.n}-band</span>
                <span className="block truncate font-semibold">{c.label}</span>
              </span>
              {phase === 2 && <span className="absolute inset-0 animate-pulse rounded-[10px] ring-2 ring-glow-turquoise/70" aria-hidden />}
              {phase >= 4 && c.id === "c1" && (
                <motion.span
                  initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 2.2, rotate: -18 }}
                  animate={{ opacity: 1, scale: 1, rotate: -9 }}
                  transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 480, damping: 18 }}
                  className="absolute -right-3 -top-4 rounded-[6px] border-2 border-turquoise bg-white px-1.5 text-[11px] font-bold text-turquoise"
                >
                  Tasdiqlandi
                </motion.span>
              )}
            </motion.div>
          );
        })}

        {/* articles */}
        {LAWS.map((l, i) => (
          <motion.div
            key={l.id}
            className={clsx(
              "absolute rounded-[12px] p-3 text-white ring-1 transition-[box-shadow,background] duration-500",
              phase >= 3 ? "bg-[#13245a] shadow-[0_0_40px_-6px_rgb(255_107_94/0.55)] ring-[#ff6b5e]/50" : "bg-white/[0.06] ring-white/15",
            )}
            style={{ left: pct(LAW_X, W), top: pct(l.y, H), width: pct(W - LAW_X, W) }}
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.15 + i * 0.1 }}
          >
            <p className="flex items-center gap-1.5 text-[10.5px] text-white/60">
              <Scale className="size-3 text-saffron" aria-hidden /> {l.title}
            </p>
            <p className="mt-0.5 text-[15px] font-semibold">{l.art}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-white/65">{l.sub}</p>
          </motion.div>
        ))}

        {/* directive */}
        <motion.div
          className={clsx(
            "absolute flex items-center gap-2.5 rounded-full px-4 py-2 text-[13px] font-semibold transition-[background,box-shadow,color] duration-700",
            phase >= 4
              ? "bg-gradient-to-r from-saffron to-saffron-deep text-night shadow-[0_0_50px_-6px_rgb(255_216_107/0.8)]"
              : "bg-white/[0.06] text-white/45 ring-1 ring-white/10",
          )}
          style={{ left: pct(DOC.x, W), top: pct(DOC.y, H) }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.3 }}
        >
          <FileCheck2 className="size-4" aria-hidden />
          Körsatma loyihasi, DOCX
        </motion.div>
      </div>
    </div>
  );
}
