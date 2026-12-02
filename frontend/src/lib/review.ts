/** The next finding still waiting for a decision, after `currentId` in list order (wraps around). */
export function nextPending<T extends { id: number; decision: string }>(list: T[], currentId: number | null): number | null {
  if (!list.length) return null;
  const start = currentId === null ? -1 : list.findIndex((x) => x.id === currentId);
  for (let step = 1; step <= list.length; step++) {
    const item = list[(start + step + list.length) % list.length];
    if (item.decision === "pending" && item.id !== currentId) return item.id;
  }
  return null;
}

/** Stroke geometry for an SVG progress ring of radius r. */
export function ring(value: number, max: number, r: number): { circumference: number; offset: number } {
  const circumference = 2 * Math.PI * r;
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return { circumference, offset: circumference * (1 - share) };
}
