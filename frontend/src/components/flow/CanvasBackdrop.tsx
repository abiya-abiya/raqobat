/* The night sky behind every graph: a slow nebula in the page's colours, two layers of stars that
   drift slower than the graph when it pans and zooms (depth), a faint girih, a soft light that
   follows the pointer, grain and a vignette. The graph's own dot grid and registration crosses sit
   on top and move one to one with the cards. Decoration only: nothing here takes a click. */
import { useOnViewportChange } from "@xyflow/react";
import clsx from "clsx";
import { useEffect, useRef } from "react";
import { Girih } from "../fx";

export type CanvasTone = "cobalt" | "teal" | "gold" | "dawn";

export function CanvasBackdrop({ tone = "cobalt" }: { tone?: CanvasTone }) {
  const ref = useRef<HTMLDivElement>(null);

  // parallax: the star layers read the viewport from CSS variables, so panning never re-renders React
  useOnViewportChange({
    onChange: ({ x, y, zoom }) => {
      const el = ref.current;
      if (!el) return;
      el.style.setProperty("--pan-x", `${x}px`);
      el.style.setProperty("--pan-y", `${y}px`);
      el.style.setProperty("--pan-z", String(zoom));
    },
  });

  // a soft light under the pointer, like a lamp over the board
  useEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    const move = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
      el.style.setProperty("--spot", "1");
    };
    const leave = () => el.style.setProperty("--spot", "0");
    host.addEventListener("pointermove", move, { passive: true });
    host.addEventListener("pointerleave", leave);
    return () => {
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={ref} className={clsx("canvas-backdrop", `tone-${tone}`)} aria-hidden>
      <span className="neb neb-a" />
      <span className="neb neb-b" />
      <span className="neb neb-c" />
      <span className="stars stars-far" />
      <span className="stars stars-near" />
      <Girih opacity={0.045} className="[mask-image:radial-gradient(75%_75%_at_50%_45%,#000,transparent_85%)]" />
      <span className="canvas-spot" />
      <span className="grain grain-dark" />
      <span className="canvas-vignette" />
    </div>
  );
}
