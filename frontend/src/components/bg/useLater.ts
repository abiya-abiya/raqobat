import { useEffect, useState } from "react";
import type { RefObject } from "react";

/** True once the browser has a quiet moment: decoration loads after the page's own work. */
export function useIdle(timeout = 2000): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const h = window.requestIdleCallback(() => setIdle(true), { timeout });
      return () => window.cancelIdleCallback(h);
    }
    const h = setTimeout(() => setIdle(true), 600);
    return () => clearTimeout(h);
  }, [timeout]);
  return idle;
}

/** True once the element comes within `margin` of the viewport (and stays true). */
export function useNear(ref: RefObject<Element | null>, margin = "400px"): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin, near]);
  return near;
}
