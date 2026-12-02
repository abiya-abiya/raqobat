/* Event kinds of the replay: one colour and one plain-words label each, used by the timeline, the lane and the alert. */
import type { ReplayKind } from "../../lib/types";

export const KIND_COLOR: Record<ReplayKind, string> = {
  moved_together: "#b8302b", // carmine
  cluster: "#9333ea", // the cartel purple used on the desk
  withhold_rise: "#e39a21", // amber bar
  leader_jump: "#1f3f8f", // cobalt
};

export const KIND_LABEL: Record<ReplayKind, string> = {
  moved_together: "Bir kunda birga özgardi",
  cluster: "Narxlar bir joyga yiğildi",
  withhold_rise: "Taklif kamaydi, narx köterildi",
  leader_jump: "Yetakçi narxni köterdi",
};

/** neutral colour for markers that summarise several kinds (the wall) */
export const ANY_COLOR = "#b8302b";

export const SIGNAL_BAND = "#4f7cc4";

/** "84%" from 0..1 */
export const pct0 = (x: number) => `${Math.round(x * 100)}%`;

/** "03.11" from an ISO day */
export function shortDay(iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[2]}.${m[1]}` : iso;
}
