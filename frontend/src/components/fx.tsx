/* Visual effects shared by the landing page and the app.
   Every animated piece checks prefers-reduced-motion and falls back to a still state. */
import clsx from "clsx";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { ring } from "../lib/review";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Fades content in once it scrolls into view. */
export function Reveal({
  children,
  delay = 0,
  y = 18,
  className,
  as = "div",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  as?: "div" | "section" | "li";
}) {
  const reduce = useReducedMotion();
  const Comp = motion[as];
  return (
    <Comp
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y }}
      whileInView={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.7, ease: EASE, delay }}
    >
      {children}
    </Comp>
  );
}

/** Counts up to `value` the first time it becomes visible. */
export function AnimatedNumber({
  value,
  duration = 1.4,
  className,
  format = (n: number) => Math.round(n).toLocaleString("ru-RU").replace(/ /g, " "),
}: {
  value: number;
  duration?: number;
  className?: string;
  format?: (n: number) => string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      setShown(value);
      return;
    }
    const controls = animate(0, value, { duration, ease: EASE, onUpdate: setShown });
    return () => controls.stop();
  }, [inView, value, duration, reduce]);
  return (
    <span ref={ref} className={className}>
      {format(shown)}
    </span>
  );
}

/** Progress ring with a tile-gradient stroke. */
export function ProgressRing({
  value,
  max,
  size = 64,
  stroke = 7,
  tone = "tile",
  children,
  className,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  tone?: "tile" | "carmine" | "turquoise";
  children?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const r = (size - stroke) / 2;
  const { circumference, offset } = ring(value, max, r);
  const stops =
    tone === "carmine"
      ? ["#e0574f", "#b8302b"]
      : tone === "turquoise"
        ? ["#22b8ad", "#0b7f7a"]
        : ["#2a52b0", "#0b7f7a"];
  return (
    <div className={clsx("relative inline-grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={stops[0]} />
            <stop offset="100%" stopColor={stops[1]} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.1} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#g${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: reduce ? offset : circumference }}
          whileInView={{ strokeDashoffset: offset }}
          viewport={{ once: true }}
          transition={{ duration: reduce ? 0 : 1.3, ease: EASE }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** Eight-point star lattice (khatam) after Samarkand tilework. */
export function Girih({ className, opacity = 0.08, color = "#ffffff", size = 72 }: { className?: string; opacity?: number; color?: string; size?: number }) {
  const id = useId();
  const c = size / 2;
  const a = size * 0.3;
  const b = a * Math.SQRT1_2;
  const square = `${c - a},${c - a} ${c + a},${c - a} ${c + a},${c + a} ${c - a},${c + a}`;
  const diamond = `${c},${c - a - b * 0.42} ${c + a + b * 0.42},${c} ${c},${c + a + b * 0.42} ${c - a - b * 0.42},${c}`;
  return (
    <svg className={clsx("pointer-events-none absolute inset-0 h-full w-full", className)} aria-hidden>
      <defs>
        <pattern id={`p${id}`} width={size} height={size} patternUnits="userSpaceOnUse">
          <g fill="none" stroke={color} strokeOpacity={opacity} strokeWidth="1">
            <polygon points={square} />
            <polygon points={diamond} />
            <circle cx={c} cy={c} r={a * 0.38} />
            <path d={`M0 0 L${c - a} ${c - a} M${size} 0 L${c + a} ${c - a} M0 ${size} L${c - a} ${c + a} M${size} ${size} L${c + a} ${c + a}`} />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#p${id})`} />
    </svg>
  );
}

/** Slow-moving colour fields behind dark sections. */
export function Aurora({ className }: { className?: string }) {
  return (
    <div className={clsx("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden>
      <div className="aurora-blob aurora-a" />
      <div className="aurora-blob aurora-b" />
      <div className="aurora-blob aurora-c" />
    </div>
  );
}

/** A painted brush stroke that draws itself when it enters the view. */
export function BrushStroke({
  className,
  color = "var(--color-saffron)",
  delay = 0,
  variant = 0,
}: {
  className?: string;
  color?: string;
  delay?: number;
  variant?: 0 | 1;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const d =
    variant === 0
      ? "M8 34 C 70 18, 150 14, 236 20 S 380 32, 452 16"
      : "M10 22 C 90 40, 190 6, 290 22 S 420 30, 450 18";
  return (
    <svg viewBox="0 0 460 50" preserveAspectRatio="none" className={clsx("pointer-events-none", className)} aria-hidden>
      <defs>
        <filter id={`f${id}`} x="-5%" y="-40%" width="110%" height="180%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035 0.6" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="9" />
        </filter>
      </defs>
      <motion.path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="22"
        strokeLinecap="round"
        filter={`url(#f${id})`}
        initial={{ pathLength: reduce ? 1 : 0, opacity: 0.9 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: reduce ? 0 : 1.1, ease: [0.65, 0, 0.35, 1], delay }}
      />
    </svg>
  );
}

/** Card with a light that follows the pointer. */
export function SpotlightCard({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return (
    <div onPointerMove={onMove} className={clsx("spotlight", className)} style={style}>
      {children}
    </div>
  );
}

/** Endless horizontal ticker. */
export function Marquee({ children, className, speed = 60 }: { children: ReactNode; className?: string; speed?: number }) {
  return (
    <div className={clsx("marquee group relative overflow-hidden", className)}>
      <div className="marquee-track flex w-max" style={{ animationDuration: `${speed}s` }}>
        <div className="flex shrink-0 gap-3 pr-3">{children}</div>
        <div className="flex shrink-0 gap-3 pr-3" aria-hidden>
          {children}
        </div>
      </div>
    </div>
  );
}
