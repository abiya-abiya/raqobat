import type { CaseStatus, EntityKind } from "../../lib/types";

export const STATUS_LABEL: Record<CaseStatus, string> = { open: "Oçiq", review: "Tekşiruvda", closed: "Yopilgan" };

export const STATUS_TONE: Record<CaseStatus, string> = {
  open: "border-cobalt/30 bg-cobalt/8 text-cobalt",
  review: "border-saffron/50 bg-saffron/15 text-ink",
  closed: "border-rule-strong bg-porcelain text-ink-soft",
};

export const KIND_LABEL: Record<EntityKind, string> = { market: "Bozor", seller: "Sotuvçi", signal: "Signal", law: "Modda" };

export const KIND_PLURAL: Record<EntityKind, string> = {
  market: "Bozorlar",
  seller: "Sotuvçilar",
  signal: "Signallar",
  law: "Moddalar",
};
