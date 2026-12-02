import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ReplayMarket } from "../../lib/types";
import { IndexStrip } from "./IndexStrip";
import { ReplayLane } from "./ReplayLane";
import { Timeline, eventMarkers } from "./Timeline";
import { initialPlayback } from "./playback";

/** Fixture: five sellers over six days; three of them settle on one price on day 4. */
export function fixture(): ReplayMarket {
  const days = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06"];
  const price = (id: number, d: number) => (id <= 3 && d >= 3 ? 1060 + id : 1000 + id * 40);
  return {
    market: { code: "lpg", title: "Test bozor", unit: "tonna", regulated: false },
    period_days: 30,
    days,
    synthetic: true,
    sellers: [1, 2, 3, 4, 5].map((id) => ({ id, name: `Sotuvçi ${id}`, synthetic: true, simulated: true })),
    frames: days.map((day, d) => ({
      day,
      index: 1100 + d * 5,
      volume: 100 + d * 10,
      deal_price: null,
      sellers: [1, 2, 3, 4, 5].map((id) => ({ id, price: price(id, d), offered: 50 + id * 10, sold: 5 })),
    })),
    events: [{ id: "moved_together:2026-11-04:1-2-3", kind: "moved_together", day: "2026-11-04", sellers: [1, 2, 3], strength: 0.8, text: "3 sotuvçi", accuracy: 0.84, accuracy_n: 200, alert: true, laws: [{ ref: "competition:19", why: "3 ta mustaqil sotuvçi" }], law_note: "" }],
    signals: [],
  };
}

describe("replay views render", () => {
  const data = fixture();
  it("draws the lane with a band and a glowing seller", () => {
    const html = renderToStaticMarkup(<ReplayLane data={data} pos={3} events={data.events} />);
    expect(html).toContain("bir narx");
    expect(html).toContain("replay-pulse");
    expect(html.match(/<circle/g)!.length).toBeGreaterThan(5);
  });
  it("draws the strip and the timeline", () => {
    expect(renderToStaticMarkup(<IndexStrip frames={data.frames} pos={2.5} onSeek={() => {}} />)).toContain("polyline");
    const html = renderToStaticMarkup(<Timeline days={data.days} markers={eventMarkers(data.events, data.days)} state={initialPlayback(6, 3)} dispatch={() => {}} />);
    expect(html).toContain("Keyingi signal");
    expect(html).toContain("16x");
  });
});
