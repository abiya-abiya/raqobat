import { describe, expect, it } from "vitest";
import { DAY_MS, initialPlayback, playbackReducer as r, type PlaybackState } from "./playback";

const playing = (over: Partial<PlaybackState> = {}): PlaybackState => ({ ...initialPlayback(10), playing: true, ...over });

describe("playback", () => {
  it("1x plays one day in 2 seconds, faster speeds scale", () => {
    expect(r(playing(), { type: "tick", dtMs: DAY_MS, alertDays: [] }).pos).toBeCloseTo(1);
    expect(r(playing({ speed: 8 }), { type: "tick", dtMs: DAY_MS / 2, alertDays: [] }).pos).toBeCloseTo(4);
    expect(r(playing({ speed: 16 }), { type: "tick", dtMs: 500, alertDays: [] }).pos).toBeCloseTo(4);
  });

  it("does nothing while paused", () => {
    const s = initialPlayback(10);
    expect(r(s, { type: "tick", dtMs: 5000, alertDays: [] })).toBe(s);
  });

  it("stops exactly on an alert day it crosses", () => {
    const s = r(playing({ speed: 16 }), { type: "tick", dtMs: 1000, alertDays: [3] });
    expect(s.pos).toBe(3);
    expect(s.playing).toBe(false);
    expect(s.lastAlertStop).toBe(3);
  });

  it("stops on the first of several alert days", () => {
    const s = r(playing({ speed: 16 }), { type: "tick", dtMs: 1000, alertDays: [6, 3] });
    expect(s.pos).toBe(3);
  });

  it("does not stop when stop-at-alert is off", () => {
    const s = r(playing({ speed: 16, stopAtAlert: false }), { type: "tick", dtMs: 1000, alertDays: [3] });
    expect(s.pos).toBeCloseTo(8);
    expect(s.playing).toBe(true);
  });

  it("does not stop twice on the same day after resuming", () => {
    let s = r(playing({ speed: 4 }), { type: "tick", dtMs: 1000, alertDays: [2] });
    expect(s.pos).toBe(2);
    s = r(s, { type: "play" });
    s = r(s, { type: "tick", dtMs: 100, alertDays: [2] });
    expect(s.playing).toBe(true);
    expect(s.pos).toBeGreaterThan(2);
  });

  it("stops at the next separate alert day after resuming", () => {
    let s = r(playing({ speed: 16 }), { type: "tick", dtMs: 400, alertDays: [1, 5] });
    expect(s.pos).toBe(1);
    s = r(r(s, { type: "play" }), { type: "tick", dtMs: 600, alertDays: [1, 5] });
    expect(s.pos).toBe(5);
  });

  it("pauses on the last day at the end of the tape and rewinds on play", () => {
    let s = r(playing({ speed: 16, pos: 8 }), { type: "tick", dtMs: 1000, alertDays: [] });
    expect(s.pos).toBe(9);
    expect(s.playing).toBe(false);
    s = r(s, { type: "play" });
    expect(s.pos).toBe(0);
    expect(s.playing).toBe(true);
  });

  it("steps by whole days, pauses and clamps", () => {
    let s = r(playing({ pos: 2.4 }), { type: "step", delta: 1 });
    expect(s.pos).toBe(3);
    expect(s.playing).toBe(false);
    s = r(s, { type: "step", delta: -1 });
    expect(s.pos).toBe(2);
    expect(r(initialPlayback(10), { type: "step", delta: -1 }).pos).toBe(0);
    expect(r(initialPlayback(10, 9), { type: "step", delta: 1 }).pos).toBe(9);
  });

  it("seek rounds and clamps, and keeps playing", () => {
    expect(r(playing(), { type: "seek", index: 4.4 }).pos).toBe(4);
    expect(r(playing(), { type: "seek", index: 4 }).playing).toBe(true);
    expect(r(playing(), { type: "seek", index: 99 }).pos).toBe(9);
    expect(r(playing(), { type: "seek", index: -3 }).pos).toBe(0);
  });

  it("next and previous event jump to the neighbouring event day", () => {
    const events = [2, 5, 7];
    expect(r(initialPlayback(10), { type: "nextEvent", events }).pos).toBe(2);
    expect(r(initialPlayback(10, 2), { type: "nextEvent", events }).pos).toBe(5);
    expect(r(initialPlayback(10, 8), { type: "nextEvent", events }).pos).toBe(8);
    expect(r(initialPlayback(10, 5), { type: "prevEvent", events }).pos).toBe(2);
    expect(r(initialPlayback(10, 1), { type: "prevEvent", events }).pos).toBe(1);
    const mid = { ...initialPlayback(10), pos: 5.5 };
    expect(r(mid, { type: "prevEvent", events }).pos).toBe(5);
    expect(r(mid, { type: "nextEvent", events }).pos).toBe(7);
  });

  it("a tape of one day cannot play", () => {
    expect(r(initialPlayback(1), { type: "play" }).playing).toBe(false);
  });

  it("changing the length clamps the position", () => {
    expect(r(initialPlayback(10, 9), { type: "setLength", length: 5 }).pos).toBe(4);
  });
});

describe("resuming after an alert stop", () => {
  it("plays through the rest of the same run of alert days and stops at the next separate one", async () => {
    const { initialPlayback, playbackReducer } = await import("./playback");
    const alerts = [3, 4, 5, 6, 12];
    let s = playbackReducer(initialPlayback(20), { type: "play" });
    s = { ...s, speed: 16 };
    for (let i = 0; i < 20 && s.playing; i++) s = playbackReducer(s, { type: "tick", dtMs: 100, alertDays: alerts });
    expect(s.pos).toBe(3);
    s = playbackReducer(s, { type: "play" });
    for (let i = 0; i < 40 && s.playing; i++) s = playbackReducer(s, { type: "tick", dtMs: 100, alertDays: alerts });
    expect(s.pos).toBe(12);
    expect(s.lastAlertStop).toBe(12);
  });
});

describe("one pattern, one stop", () => {
  it("treats alert days with gaps of up to two quiet days as one run", async () => {
    const { initialPlayback, playbackReducer } = await import("./playback");
    const alerts = [3, 5, 8, 15];
    let s = playbackReducer(playbackReducer(initialPlayback(20), { type: "play" }), { type: "setSpeed", speed: 16 });
    for (let i = 0; i < 20 && s.playing; i++) s = playbackReducer(s, { type: "tick", dtMs: 100, alertDays: alerts });
    expect(s.pos).toBe(3);
    s = playbackReducer(s, { type: "play" });
    for (let i = 0; i < 40 && s.playing; i++) s = playbackReducer(s, { type: "tick", dtMs: 100, alertDays: alerts });
    expect(s.pos).toBe(15);
  });
});
