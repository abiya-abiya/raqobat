import type { Decision, RunStatus, Severity } from "./types";

export const SEVERITY_LABEL: Record<Severity, string> = {
  high: "Yuqori",
  medium: "Örta",
  low: "Past",
};

export const SEVERITY_TONE: Record<Severity, { text: string; bg: string; bar: string }> = {
  high: { text: "text-carmine", bg: "bg-carmine-50", bar: "bg-carmine" },
  medium: { text: "text-amber", bg: "bg-amber-50", bar: "bg-amber-bar" },
  low: { text: "text-low-ink", bg: "bg-low-50", bar: "bg-low" },
};

export const DECISION_LABEL: Record<Decision, string> = {
  pending: "Kutilmoqda",
  confirmed: "Tasdiqlandi",
  rejected: "Rad etildi",
};

export const RUN_LABEL: Record<RunStatus, string> = {
  none: "Tahlil qilinmagan",
  running: "Tahlil ketmoqda",
  done: "Tahlil tayyor",
  partial: "Qisman tahlil qilingan",
};

export const OP_LABEL = {
  changed: "Özgargan",
  added: "Qöşilgan",
  removed: "Öçirilgan",
} as const;

export function llmLabel(name: string | undefined): { short: string; hint: string } {
  if (!name) return { short: "…", hint: "" };
  if (name.startsWith("claude")) {
    return {
      short: "Claude",
      hint: "Bandlarni Claude Haiku saralaydi, şubhalilarini Claude Sonnet qonun bilan soliştiradi.",
    };
  }
  return {
    short: "Kalit söz rejimi",
    hint: "API kaliti ulanmagan. Bandlar profil kalit sözlari böyiça belgilanadi; natija namunaviy.",
  };
}

/** Radar screen kinds; the same labels as ziyrak/market/screens.py KINDS. */
export const SIGNAL_KIND_LABEL: Record<string, string> = {
  parallel_price: "Parallel narx",
  price_rigidity: "Narx qotişi",
  supply_withholding: "Hajmni uşlab qoliş",
  dominant_spike: "Ustun mavqe narxi",
  pass_through: "Çakana narx asimmetriyasi",
  variance_screen: "Statistik ekran (Imhof)",
};
