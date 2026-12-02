import { diffArrays } from "diff";

export interface WordPart {
  value: string;
  added: boolean;
  removed: boolean;
}

/** Words and the whitespace between them; Unicode-aware, so Cyrillic words stay whole. */
const TOKEN = /\s+|[^\s]+/gu;

/** Word-level diff that works for Uzbek Latin, Uzbek Cyrillic and Russian alike. */
export function wordDiff(oldText: string, newText: string): WordPart[] {
  const a = oldText.match(TOKEN) ?? [];
  const b = newText.match(TOKEN) ?? [];
  const out: WordPart[] = [];
  for (const change of diffArrays(a, b)) {
    const part = { value: change.value.join(""), added: !!change.added, removed: !!change.removed };
    const last = out[out.length - 1];
    if (last && last.added === part.added && last.removed === part.removed) last.value += part.value;
    else out.push(part);
  }
  return out;
}
