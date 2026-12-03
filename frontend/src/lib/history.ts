/* A market with synthetic history before its real UZEX data: where the boundary falls on a list of trading days,
   and the words that say which part is which. */
import { formatDate } from "./format";
import type { RadarHistory } from "./types";

export const BOUNDARY_LABEL = "sintetik tarix | haqiqiy maʼlumot";

/** Index of the first real day in `days` (sorted ISO dates), or null when there is no boundary inside them. */
export function boundaryIndex(days: readonly string[], realFrom: string | null | undefined): number | null {
  if (!realFrom) return null;
  const i = days.findIndex((d) => d >= realFrom);
  return i > 0 ? i : null;
}

export function historyNote(h: RadarHistory): string {
  return `${formatDate(h.synthetic_until)} gaça tarix sintetik (Namuna sotuvçilar), ${formatDate(h.real_from)} dan boşlab haqiqiy UZEX maʼlumoti.`;
}

/** Which part a day belongs to. */
export function partOf(day: string | undefined, h: RadarHistory | null | undefined): "synthetic" | "real" | null {
  if (!day || !h) return null;
  return day < h.real_from ? "synthetic" : "real";
}
