/* Camera controls shared by the inspector's desk and the boards (documents map, collections,
   editions): a zoom bar with the scale and a full-size toggle, soft wheel zoom around the pointer,
   zoom steps that add up, and a full-size mode that uses the browser's full screen when allowed. */
import { Panel, useReactFlow, useViewport } from "@xyflow/react";
import clsx from "clsx";
import { Maximize, Minimize, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { wheelFactor, zoomAround } from "../desk/zoom";

/** Below this zoom desk cards switch to their big-type face (semantic zoom). */
export const FAR_ZOOM = 0.55;

/** Zoom controls with the current scale (click: show everything) and the full-size toggle. It also
    tells the canvas its zoom, so labels in focus keep a readable size, and reports "far" if asked. */
export function ZoomBar({
  canvas,
  onFar,
  full,
  onFull,
  onZoom,
  onFit,
}: {
  canvas: RefObject<HTMLElement | null>;
  onFar?: (far: boolean) => void;
  full: boolean;
  onFull: () => void;
  onZoom: (dir: 1 | -1) => void;
  onFit: () => void;
}) {
  const { zoom } = useViewport();
  const far = zoom < FAR_ZOOM;
  useEffect(() => {
    onFar?.(far);
  }, [far, onFar]);
  useEffect(() => {
    canvas.current?.style.setProperty("--desk-zoom", String(zoom));
  }, [zoom, canvas]);
  return (
    <Panel position="bottom-left" className="!m-3 flex items-center gap-0.5 rounded-full bg-night/85 p-1 text-white ring-1 ring-white/15 backdrop-blur">
      <button type="button" className="desk-zoom" onClick={() => onZoom(-1)} aria-label="Kiçraytiriş" title="Kiçraytiriş (−)">
        <Minus className="size-4" aria-hidden />
      </button>
      <button type="button" className="desk-zoom w-14 text-[12.5px] font-semibold tabular-nums" onClick={onFit} title="Hammasini körsatiş (0)">
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" className="desk-zoom" onClick={() => onZoom(1)} aria-label="Kattalaştiriş" title="Kattalaştiriş (+)">
        <Plus className="size-4" aria-hidden />
      </button>
      <span className="mx-1 h-5 w-px bg-white/20" aria-hidden />
      <button type="button" className="desk-zoom desk-zoom-full" onClick={onFull} aria-label={full ? "Kiçraytiriş" : "Butun ekran"} title={full ? "Kiçraytiriş (Esc)" : "Butun ekran (F)"}>
        {full ? <Minimize className="size-[18px]" aria-hidden /> : <Maximize className="size-[18px]" aria-hidden />}
      </button>
    </Panel>
  );
}

/** Shown for a moment when a plain wheel scrolls the page past a board that sits inside the page. */
export function WheelHint({ show }: { show: boolean }) {
  return (
    <div
      className={clsx(
        "pointer-events-none absolute inset-0 z-[6] grid place-items-center bg-night/30 transition-opacity duration-300",
        show ? "opacity-100" : "opacity-0",
      )}
      aria-hidden
    >
      <p className="rounded-full bg-night/90 px-4 py-2 text-[13.5px] font-semibold text-white ring-1 ring-white/20">
        Kattalaştiriş: Ctrl + ğildirak yoki +/−. Butun ekran: F yoki burçakdagi belgi
      </p>
    </div>
  );
}

/** Soft wheel zoom on `el`: about 20% per mouse notch and a few percent per pinch step, eased over a
    few frames around the pointer; quick notches add up. While `free()` is false (a board inside the
    page) the plain wheel scrolls the page and only Ctrl/Cmd or a pinch zooms. */
export function useSoftWheel(el: RefObject<HTMLElement | null>, opts: { free: () => boolean; onUser?: () => void; min?: number; max?: number }) {
  const flow = useReactFlow();
  const [hint, setHint] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const wheel = useRef<{ target: number; px: number; py: number; raf: number } | null>(null);
  const opt = useRef(opts);
  opt.current = opts;
  const stopGlide = useCallback(() => {
    if (wheel.current) cancelAnimationFrame(wheel.current.raf);
    wheel.current = null;
  }, []);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const step = () => {
      const w = wheel.current;
      if (!w) return;
      const v = flow.getViewport();
      const done = Math.abs(w.target - v.zoom) < 0.0008;
      const z = done ? w.target : v.zoom + (w.target - v.zoom) * 0.24;
      flow.setViewport(zoomAround(v, z, w.px, w.py));
      if (done) wheel.current = null;
      else w.raf = requestAnimationFrame(step);
    };
    const onWheel = (e: WheelEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest(".react-flow") || t.closest(".nowheel, .react-flow__minimap")) return;
      if (!opt.current.free() && !e.ctrlKey && !e.metaKey) {
        setHint(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setHint(false), 1300);
        return;
      }
      e.preventDefault();
      opt.current.onUser?.();
      const pane = (node.querySelector(".react-flow") ?? node).getBoundingClientRect();
      const px = e.clientX - pane.left;
      const py = e.clientY - pane.top;
      const lo = opt.current.min ?? 0.1;
      const hi = opt.current.max ?? 1.8;
      const target = Math.min(hi, Math.max(lo, (wheel.current?.target ?? flow.getZoom()) * wheelFactor(e)));
      if (wheel.current) Object.assign(wheel.current, { target, px, py });
      else {
        wheel.current = { target, px, py, raf: 0 };
        wheel.current.raf = requestAnimationFrame(step);
      }
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      node.removeEventListener("wheel", onWheel);
      window.clearTimeout(timer.current);
      stopGlide();
    };
  }, [flow, el, stopGlide]);
  return { stopGlide, hint };
}

/** Zoom steps of 35% that add up: a quick second press starts from where the first is heading. */
export function useZoomSteps(stopGlide: () => void, min = 0.1, max = 1.8) {
  const flow = useReactFlow();
  const goal = useRef<{ z: number; until: number } | null>(null);
  return useCallback(
    (dir: 1 | -1) => {
      const now = performance.now();
      const base = goal.current && now < goal.current.until ? goal.current.z : flow.getZoom();
      const z = Math.min(max, Math.max(min, base * (dir > 0 ? 1.35 : 1 / 1.35)));
      goal.current = { z, until: now + 240 };
      stopGlide();
      flow.zoomTo(z, { duration: 200 });
    },
    [flow, stopGlide, min, max],
  );
}

/** Full size: a fixed overlay plus the browser's full screen when allowed (the whole page goes full
    screen, so dialogs and toasts stay visible); the page behind is locked. With `keys`, F toggles it
    and Esc leaves it. `onChange` runs on every switch, e.g. to refit the view. */
export function useFullSize(opts: { keys?: boolean; onChange?: () => void } = {}) {
  const [full, setFullState] = useState(false);
  const fullRef = useRef(full);
  fullRef.current = full;
  const changed = useRef(opts.onChange);
  changed.current = opts.onChange;
  const setFull = useCallback((on: boolean) => {
    setFullState(on);
    changed.current?.();
    if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.()?.catch(() => undefined);
    if (!on && document.fullscreenElement) document.exitFullscreen?.()?.catch(() => undefined);
  }, []);
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && fullRef.current) setFullState(false);
      changed.current?.();
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [full]);
  const keys = !!opts.keys;
  useEffect(() => {
    if (!keys) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "Escape" && fullRef.current) setFull(false);
      if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setFull(!fullRef.current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keys, setFull]);
  return { full, fullRef, setFull };
}
