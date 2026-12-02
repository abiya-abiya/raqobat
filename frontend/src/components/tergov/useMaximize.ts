import { useCallback, useEffect, useState } from "react";

/** The workbench over the whole screen: it covers the app header and asks the browser for full screen.
    If the browser refuses (or the inspector leaves full screen with Esc), the overlay follows. */
export function useMaximize() {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setOn(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // leaving the page leaves full screen too
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );

  const toggle = useCallback(() => {
    if (on) {
      setOn(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    } else {
      setOn(true);
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  }, [on]);

  return { on, toggle };
}
