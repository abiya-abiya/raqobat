export interface Part {
  text: string;
  mark: boolean;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Split a clause into plain and highlighted parts around the quoted fragment. */
export function splitByQuote(text: string, quote: string): Part[] {
  const q = quote.trim();
  if (!q) return [{ text, mark: false }];
  const pattern = escapeRe(q).replace(/\s+/g, "\\s+");
  const m = new RegExp(pattern).exec(text) ?? new RegExp(pattern, "i").exec(text);
  if (!m) return [{ text, mark: false }];
  const parts: Part[] = [];
  if (m.index > 0) parts.push({ text: text.slice(0, m.index), mark: false });
  parts.push({ text: m[0], mark: true });
  const end = m.index + m[0].length;
  if (end < text.length) parts.push({ text: text.slice(end), mark: false });
  return parts;
}
