import { describe, expect, it } from "vitest";
import type { WatchSession } from "../../lib/types";
import { tapeFraction } from "../../pages/WatchHistoryPage";
import { initialPlayback } from "./playback";
import { lastUnfinished } from "./ResumePrompt";
import { periodParam, resumeUrl, snapshot, speedParam } from "./session";
import { REPLAY_PERIODS } from "./MarketReplay";

const base: WatchSession = {
  id: 7,
  scope: "market",
  market_code: "cement_42",
  title: "Portlandsement",
  demo: false,
  period_days: 90,
  total_days: 90,
  first_day: "2025-08-01",
  last_day: "2025-11-28",
  day: "2025-10-01",
  day_index: 40,
  furthest_index: 40,
  speed: 8,
  alert_days: [],
  stopped_days: [],
  note: "",
  created_at: "2026-12-02T10:00:00Z",
  updated_at: "2026-12-02T10:05:00Z",
};

describe("resume links", () => {
  it("open the same page on the same day, period and speed", () => {
    expect(resumeUrl(base)).toBe("/radar/bozor/cement_42?tab=kuzatuv&sessiya=7&davr=90&kun=2025-10-01&tezlik=8");
    expect(resumeUrl({ ...base, demo: true })).toBe("/radar/kuzatuv/demo/cement_42?sessiya=7&davr=90&kun=2025-10-01&tezlik=8");
    expect(resumeUrl({ ...base, scope: "wall", demo: true, speed: 1 })).toBe("/radar/kuzatuv?demo=1&sessiya=7&davr=90&kun=2025-10-01");
  });

  it("accept only the speeds and periods the player has", () => {
    expect(speedParam("8")).toBe(8);
    expect(speedParam("3")).toBeNull();
    expect(speedParam(null)).toBeNull();
    expect(periodParam("90", REPLAY_PERIODS)).toBe(90);
    expect(periodParam("60", REPLAY_PERIODS)).toBeNull();
  });
});

describe("snapshot", () => {
  it("holds the whole-day position, the tape span and the alert days by date", () => {
    const days = ["2025-11-24", "2025-11-25", "2025-11-26", "2025-11-27"];
    const state = { ...initialPlayback(4), pos: 2.4, speed: 4 as const };
    const body = snapshot({ scope: "wall", code: "", title: "Devor", demo: false, periodDays: 7, days, alertDays: [1, 3, 3] }, state, ["2025-11-25"]);
    expect(body).toMatchObject({ day: "2025-11-26", day_index: 2, total_days: 4, speed: 4, first_day: "2025-11-24", last_day: "2025-11-27" });
    expect(body.alert_days).toEqual(["2025-11-25", "2025-11-27"]);
    expect(body.stopped_days).toEqual(["2025-11-25"]);
  });
});

describe("history", () => {
  it("offers the newest unfinished sitting of the same thing", () => {
    const list = [
      { ...base, id: 3, market_code: "sugar" },
      { ...base, id: 2, furthest_index: 89 },
      { ...base, id: 1 },
    ];
    expect(lastUnfinished(list, "market", "cement_42", false)?.id).toBe(1);
    expect(lastUnfinished(list, "market", "cement_42", true)).toBeNull();
    expect(lastUnfinished(list, "wall", "", false)).toBeNull();
  });

  it("places a day on the tape by the calendar", () => {
    expect(tapeFraction("2025-08-01", base.first_day, base.last_day)).toBe(0);
    expect(tapeFraction("2025-11-28", base.first_day, base.last_day)).toBe(1);
    expect(tapeFraction("2025-10-01", null, base.last_day)).toBeNull();
  });
});
