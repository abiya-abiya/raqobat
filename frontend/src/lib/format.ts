import type { Severity } from "./types";

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return value;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

// The exchange and the regulator work on Tashkent time, so clock times are shown there whatever zone the
// laptop is set to. Asia/Tashkent is UTC+5 all year.
const TASHKENT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tashkent",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function tashkent(value: string): Record<string, string> | null {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return Object.fromEntries(TASHKENT.formatToParts(d).map((p) => [p.type, p.value]));
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const p = tashkent(value);
  if (!p) return formatDate(value);
  return `${p.day}.${p.month}.${p.year}, ${p.hour}:${p.minute}`;
}

/** HH:MM in Tashkent. */
export function formatTime(value: string | null | undefined): string {
  const p = value ? tashkent(value) : null;
  return p ? `${p.hour}:${p.minute}` : "—";
}

const RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export function sortFindings<T extends { severity: Severity | null; clause: { position: number } }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      (a.severity ? RANK[a.severity] : 3) - (b.severity ? RANK[b.severity] : 3) ||
      a.clause.position - b.clause.position,
  );
}

export const percent = (v: number | undefined) => (v === undefined ? "—" : `${Math.round(v * 100)}%`);

/** A search key that reads the new alphabet (Ş Ç Ğ Ö), the old one (sh ch g' o') and plain letters alike.
 *  Same rule as the backend's `entities.fold`. */
export function searchKey(text: string): string {
  return text
    .toLocaleLowerCase()
    .replace(/['`‘’ʻʼ]/g, "")
    .replace(/sh/g, "s")
    .replace(/ch/g, "c")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}
