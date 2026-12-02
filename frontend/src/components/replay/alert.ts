/* What a replay alert says and what "start a case" opens from it. */
import type { EntityKind, ReplayEvent } from "../../lib/types";
import { pct0 } from "./kinds";

export interface CaseStart {
  kind: EntityKind;
  ref: string;
  with?: string[];
}

/** Same format as backend cartel_ref: `<market>~<seller ids sorted, joined by dots>`. */
export function cartelRef(code: string, ids: readonly number[]): string {
  return `${code}~${[...new Set(ids)].sort((a, b) => a - b).join(".")}`;
}

/** A group event opens the cartel card, a leader's jump opens that seller, anything else the market. */
export function caseStartFor(ev: Pick<ReplayEvent, "kind" | "sellers">, code: string): CaseStart {
  if ((ev.kind === "moved_together" || ev.kind === "cluster") && new Set(ev.sellers).size >= 3)
    return { kind: "cartel", ref: cartelRef(code, ev.sellers), with: ["members", "market"] };
  if (ev.kind === "leader_jump" && ev.sellers.length) return { kind: "seller", ref: String(ev.sellers[0]) };
  return { kind: "market", ref: code };
}

/** "Sinovdagi aniqlik: 84%" or the not-enough-data wording. */
export function accuracyText(ev: Pick<ReplayEvent, "accuracy">): string {
  return ev.accuracy === null ? "Sinovdagi aniqlik: kam maʼlumot" : `Sinovdagi aniqlik: ${pct0(ev.accuracy)}`;
}
