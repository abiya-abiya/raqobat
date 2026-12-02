/* The replay player: a pure reducer over a fractional day position, plus the hook that drives it with
   requestAnimationFrame. One frame of the tape is one trading day; 1x plays a day in 2 seconds.
   While playing, crossing a day that carries an alert event stops the tape exactly on that day. */
import { useEffect, useReducer, useRef } from "react";

export const SPEEDS = [1, 2, 4, 8, 16] as const;
export type Speed = (typeof SPEEDS)[number];

/** milliseconds one day takes at 1x */
export const DAY_MS = 2000;

const EPS = 1e-9;

export interface PlaybackState {
  /** fractional day index, 0 .. length-1 */
  pos: number;
  playing: boolean;
  speed: Speed;
  stopAtAlert: boolean;
  length: number;
  /** the alert day the tape last stopped on by itself, null after any manual move */
  lastAlertStop: number | null;
}

export type PlaybackAction =
  | { type: "play" }
  | { type: "pause" }
  | { type: "toggle" }
  | { type: "setSpeed"; speed: Speed }
  | { type: "setStopAtAlert"; on: boolean }
  | { type: "setLength"; length: number }
  | { type: "step"; delta: number }
  | { type: "seek"; index: number }
  | { type: "nextEvent"; events: readonly number[] }
  | { type: "prevEvent"; events: readonly number[] }
  | { type: "tick"; dtMs: number; alertDays: readonly number[] };

export function initialPlayback(length: number, pos = 0): PlaybackState {
  const last = Math.max(0, length - 1);
  return { pos: Math.min(Math.max(pos, 0), last), playing: false, speed: 1, stopAtAlert: true, length, lastAlertStop: null };
}

const lastDay = (s: PlaybackState) => Math.max(0, s.length - 1);
const clampDay = (s: PlaybackState, i: number) => Math.min(Math.max(i, 0), lastDay(s));

function jump(s: PlaybackState, to: number, keepPlaying: boolean): PlaybackState {
  return { ...s, pos: clampDay(s, to), playing: keepPlaying && s.playing, lastAlertStop: null };
}

/** quiet days allowed inside one run of alerts: a pattern that holds with a pause is still one pattern */
const RUN_GAP = 2;

/** The last day of the run of alert days that contains `day` (gaps of up to RUN_GAP quiet days included). */
function runEnd(alertDays: readonly number[], day: number): number {
  const sorted = [...alertDays].sort((x, y) => x - y);
  let d = day;
  for (const x of sorted) if (x > d && x - d <= RUN_GAP + 1) d = x;
  return d;
}

export function playbackReducer(s: PlaybackState, a: PlaybackAction): PlaybackState {
  switch (a.type) {
    case "play": {
      if (s.length < 2) return s;
      // pressing play on the last day rewinds to the start
      const atEnd = s.pos >= lastDay(s) - EPS;
      return { ...s, playing: true, pos: atEnd ? 0 : s.pos, lastAlertStop: atEnd ? null : s.lastAlertStop };
    }
    case "pause":
      return s.playing ? { ...s, playing: false } : s;
    case "toggle":
      return playbackReducer(s, { type: s.playing ? "pause" : "play" });
    case "setSpeed":
      return { ...s, speed: a.speed };
    case "setStopAtAlert":
      return { ...s, stopAtAlert: a.on };
    case "setLength":
      return { ...s, length: a.length, pos: Math.min(s.pos, Math.max(0, a.length - 1)), playing: a.length < 2 ? false : s.playing };
    case "step":
      // a step is a deliberate move: it pauses and lands on a whole day
      return { ...jump(s, Math.round(s.pos) + Math.sign(a.delta) * Math.max(1, Math.abs(a.delta)), false), playing: false };
    case "seek":
      return jump(s, Math.round(a.index), true);
    case "nextEvent": {
      const next = [...a.events].sort((x, y) => x - y).find((d) => d > s.pos + EPS);
      return next === undefined ? s : { ...jump(s, next, false), playing: false };
    }
    case "prevEvent": {
      const before = [...a.events].sort((x, y) => y - x).find((d) => d < s.pos - EPS);
      return before === undefined ? s : { ...jump(s, before, false), playing: false };
    }
    case "tick": {
      if (!s.playing || s.length < 2) return s;
      const from = s.pos;
      const to = from + (a.dtMs / DAY_MS) * s.speed;
      if (s.stopAtAlert) {
        // the first alert day strictly ahead of where we were, reached by this tick
        // after a stop, the rest of that run of alert days plays through: one pattern, one stop
        const skip = s.lastAlertStop === null ? -1 : runEnd(a.alertDays, s.lastAlertStop);
        const hit = [...a.alertDays].sort((x, y) => x - y).find((d) => d > from + EPS && d <= to + EPS && d > skip);
        if (hit !== undefined && hit <= lastDay(s)) return { ...s, pos: hit, playing: false, lastAlertStop: hit };
      }
      if (to >= lastDay(s) - EPS) return { ...s, pos: lastDay(s), playing: false };
      return { ...s, pos: to };
    }
  }
}

/** Reducer plus a requestAnimationFrame loop that ticks while the tape plays. */
export function usePlayback(length: number, alertDays: readonly number[], startAt = 0) {
  const [state, dispatch] = useReducer(playbackReducer, undefined, () => initialPlayback(length, startAt));
  const alerts = useRef(alertDays);
  alerts.current = alertDays;

  useEffect(() => {
    dispatch({ type: "setLength", length });
  }, [length]);

  useEffect(() => {
    if (!state.playing) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      // a long gap (hidden tab) must not skip days: cap one step at 100 ms
      dispatch({ type: "tick", dtMs: Math.min(now - last, 100), alertDays: alerts.current });
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [state.playing]);

  return { state, dispatch };
}
