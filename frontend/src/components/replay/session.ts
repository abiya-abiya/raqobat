/* A sitting in front of the replay is saved as it goes: what is watched, the period, the day the tape is on,
   the speed and the alert days it stopped at. It is created on the first move (opening a page alone saves
   nothing), patched a moment after each change and once more as the page closes. The history lists every
   sitting, and resuming one opens the same page on the same day. */
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import type { WatchSession, WatchSessionPatch } from "../../lib/types";
import { SPEEDS, type PlaybackState, type Speed } from "./playback";

/** wait this long after the last change before saving */
export const SAVE_DELAY_MS = 1200;
/** while the tape runs, save this often */
export const PLAYING_SAVE_MS = 4000;

export interface WatchTarget {
  scope: WatchSession["scope"];
  /** the market code; empty for the wall */
  code: string;
  title: string;
  demo: boolean;
  periodDays: number;
  /** ISO days of the tape, one per frame */
  days: readonly string[];
  alertDays: readonly number[];
}

/** The page that resumes a sitting, on its day, period and speed. */
export function resumeUrl(s: Pick<WatchSession, "id" | "scope" | "market_code" | "demo" | "period_days" | "day" | "speed">): string {
  const q = new URLSearchParams();
  if (s.scope === "market" && !s.demo) q.set("tab", "kuzatuv");
  if (s.scope === "wall" && s.demo) q.set("demo", "1");
  q.set("sessiya", String(s.id));
  q.set("davr", String(s.period_days));
  if (s.day) q.set("kun", s.day);
  if (s.speed > 1) q.set("tezlik", String(s.speed));
  const path =
    s.scope === "wall"
      ? "/radar/kuzatuv"
      : s.demo
        ? `/radar/kuzatuv/demo/${encodeURIComponent(s.market_code)}`
        : `/radar/bozor/${encodeURIComponent(s.market_code)}`;
  return `${path}?${q}`;
}

/** The speed a resume link asks for, when it is one the player has. */
export function speedParam(v: string | null): Speed | null {
  const n = Number(v);
  return (SPEEDS as readonly number[]).includes(n) ? (n as Speed) : null;
}

/** The period a resume link asks for, when it is one of the offered ones. */
export function periodParam(v: string | null, offered: readonly { days: number }[]): number | null {
  const n = Number(v);
  return offered.some((o) => o.days === n) ? n : null;
}

/** What the server should hold for this position; `stops` are the alert days stopped at since the last save. */
export function snapshot(t: WatchTarget, state: PlaybackState, stops: readonly string[]): WatchSessionPatch {
  const i = Math.min(Math.max(Math.round(state.pos), 0), Math.max(0, t.days.length - 1));
  return {
    title: t.title,
    period_days: t.periodDays,
    total_days: t.days.length,
    first_day: t.days[0] ?? null,
    last_day: t.days[t.days.length - 1] ?? null,
    day: t.days[i] ?? null,
    day_index: i,
    speed: state.speed,
    alert_days: [...new Set(t.alertDays.map((d) => t.days[d]).filter(Boolean))],
    stopped_days: [...stops],
  };
}

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/**
 * Keeps the sitting saved. `sessionId` comes from the link (a resume) or is null; `onCreated` receives the id of
 * a new sitting so the page can put it in its link. The sitting is created on the first move: play, a step or
 * a seek away from where the tape opened.
 */
export function useWatchSession(
  target: WatchTarget,
  state: PlaybackState,
  sessionId: number | null,
  onCreated: (id: number) => void,
): { id: number | null; status: SaveStatus } {
  const qc = useQueryClient();
  const [id, setId] = useState<number | null>(sessionId);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const idRef = useRef(id);
  idRef.current = id;
  const creating = useRef(false);
  const stops = useRef<Set<string>>(new Set());
  const openedAt = useRef(Math.round(state.pos));
  const latest = useRef({ target, state });
  latest.current = { target, state };
  const onCreatedRef = useRef(onCreated);
  onCreatedRef.current = onCreated;
  const dirty = useRef(false);

  const save = useCallback(
    async (keepalive = false) => {
      const { target: t, state: s } = latest.current;
      const sent = [...stops.current];
      const body = snapshot(t, s, sent);
      try {
        if (idRef.current === null) {
          if (creating.current) return;
          creating.current = true;
          setStatus("saving");
          const made = await api.radar.createSession({ ...body, scope: t.scope, market_code: t.code, demo: t.demo });
          idRef.current = made.id;
          setId(made.id);
          onCreatedRef.current(made.id);
        } else {
          if (!keepalive) setStatus("saving");
          await api.radar.patchSession(idRef.current, body, keepalive);
        }
        sent.forEach((d) => stops.current.delete(d));
        dirty.current = false;
        if (!keepalive) setStatus("saved");
        void qc.invalidateQueries({ queryKey: ["radar", "sessions"] });
      } catch {
        if (!keepalive) setStatus("error");
      } finally {
        creating.current = false;
      }
    },
    [qc],
  );

  // the alert day the tape stopped on by itself counts as seen
  useEffect(() => {
    const at = state.lastAlertStop;
    if (at !== null && target.days[at]) stops.current.add(target.days[at]);
  }, [state.lastAlertStop, target.days]);

  const day = Math.round(state.pos);
  // a resumed sitting is not touched until the tape moves: a stale link must not overwrite where it got to
  const moved = useRef(false);
  if (state.playing || day !== openedAt.current) moved.current = true;
  useEffect(() => {
    if (!moved.current) return;
    dirty.current = true;
    // playing: save now and then (every few days at 1x), paused: a moment after the last change
    const t = window.setTimeout(() => void save(), SAVE_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [day, state.speed, state.playing, state.lastAlertStop, save]);
  // at high speed the day changes faster than the delay, so a running tape also saves on a clock
  useEffect(() => {
    if (!state.playing) return;
    const t = window.setInterval(() => void save(), PLAYING_SAVE_MS);
    return () => window.clearInterval(t);
  }, [state.playing, save]);

  // the last position goes out as the page closes or the player goes away
  useEffect(() => {
    const flush = () => {
      if (dirty.current && idRef.current !== null) void save(true);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [save]);

  return { id, status };
}
