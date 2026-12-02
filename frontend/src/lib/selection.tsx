import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

/** The document and version the inspector is working on, shared by all pages. */
interface Selection {
  docId: number | null;
  versionId: number | null;
}

interface SelectionApi extends Selection {
  select: (docId: number | null, versionId: number | null) => void;
}

const KEY = "ziyrak.selection";
const Ctx = createContext<SelectionApi | null>(null);

function load(): Selection {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Selection;
  } catch {
    /* ignore broken storage */
  }
  return { docId: null, versionId: null };
}

export function SelectionProvider({ children }: { children: ReactNode }) {
  const [sel, setSel] = useState<Selection>(load);
  const select = useCallback((docId: number | null, versionId: number | null) => {
    const next = { docId, versionId };
    setSel(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage may be unavailable */
    }
  }, []);
  const value = useMemo(() => ({ ...sel, select }), [sel, select]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSelection(): SelectionApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSelection outside SelectionProvider");
  return v;
}
