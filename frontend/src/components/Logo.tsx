/* Ziyrak Radar mark: an eight-point Samarkand star (khatam) whose tips are graph
   nodes joined by a thin ring, a white Z, and the reviewer's saffron brush stroke. */
import { useId } from "react";

function star(cx: number, cy: number, R: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const rad = ((-90 + i * 22.5) * Math.PI) / 180;
    const d = i % 2 === 0 ? R : r;
    pts.push(`${(cx + d * Math.cos(rad)).toFixed(2)},${(cy + d * Math.sin(rad)).toFixed(2)}`);
  }
  return pts.join(" ");
}

const NODES = Array.from({ length: 8 }, (_, i) => {
  const rad = ((-90 + i * 45) * Math.PI) / 180;
  return { x: 24 + 17.2 * Math.cos(rad), y: 24 + 17.2 * Math.sin(rad) };
});

export function Logo({ className, title = "Ziyrak Radar" }: { className?: string; title?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label={title}>
      <defs>
        <linearGradient id={`lg${id}`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#2f5fd0" />
          <stop offset="55%" stopColor="#1f3f8f" />
          <stop offset="100%" stopColor="#0b7f7a" />
        </linearGradient>
        <radialGradient id={`lh${id}`} cx="0.35" cy="0.25" r="0.6">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <polygon points={star(24, 24, 23, 17.6)} fill={`url(#lg${id})`} stroke={`url(#lg${id})`} strokeWidth="1.4" strokeLinejoin="round" />
      <polygon points={star(24, 24, 23, 17.6)} fill={`url(#lh${id})`} />
      <polygon
        points={NODES.map((n) => `${n.x.toFixed(2)},${n.y.toFixed(2)}`).join(" ")}
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.28"
        strokeWidth="0.8"
      />
      {NODES.map((n, i) => (
        <circle key={i} cx={n.x} cy={n.y} r={i % 2 === 0 ? 1.7 : 1.25} fill={i === 1 ? "#ffd86b" : "#ffffff"} fillOpacity={i % 2 === 0 ? 0.95 : 0.7} />
      ))}
      <path d="M15.8 34.2 C 20.5 32.6, 26.8 35.2, 32.4 33.4" fill="none" stroke="#ffd86b" strokeWidth="3" strokeLinecap="round" />
      <path d="M17.6 16.6 H30.4 L17.6 30.6 H30.4" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
