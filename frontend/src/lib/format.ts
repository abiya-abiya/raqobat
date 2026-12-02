import type { Severity } from "./types";

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return value;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return formatDate(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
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
