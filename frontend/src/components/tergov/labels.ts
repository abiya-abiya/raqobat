import type { BoardKind, CaseStatus, CustomType } from "../../lib/types";

export const STATUS_LABEL: Record<CaseStatus, string> = { open: "Oçiq", review: "Tekşiruvda", closed: "Yopilgan" };

export const STATUS_TONE: Record<CaseStatus, string> = {
  open: "border-cobalt/30 bg-cobalt/8 text-cobalt",
  review: "border-saffron/50 bg-saffron/15 text-ink",
  closed: "border-rule-strong bg-porcelain text-ink-soft",
};

export const KIND_LABEL: Record<BoardKind, string> = {
  market: "Bozor",
  seller: "Sotuvçi",
  signal: "Signal",
  law: "Modda",
  cartel: "Ehtimoliy kartel",
  custom: "Öz kartam",
};

export const KIND_PLURAL: Record<BoardKind, string> = {
  market: "Bozorlar",
  seller: "Sotuvçilar",
  signal: "Signallar",
  law: "Moddalar",
  cartel: "Kartellar",
  custom: "Öz kartalarim",
};

export const CUSTOM_LABEL: Record<CustomType, string> = { person: "Şaxs", address: "Manzil", document: "Hujjat", fact: "Fakt" };

export const CUSTOM_HINT: Record<CustomType, string> = {
  person: "rahbar, taʼsisçi, vakil",
  address: "ombor, ofis, yuridik manzil",
  document: "şartnoma, xat, buyruq",
  fact: "kuzatuv, guvohlik, raqam",
};
