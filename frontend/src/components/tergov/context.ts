import { createContext, useContext } from "react";

export interface BoardActions {
  updateNote: (id: string, text: string) => void;
  removeNote: (id: string) => void;
  /** node ids tied by a string to the selected card; empty when nothing is selected */
  focus: Set<string> | null;
}

export const BoardContext = createContext<BoardActions | null>(null);

export function useBoard(): BoardActions {
  const ctx = useContext(BoardContext);
  if (!ctx) throw new Error("useBoard outside BoardCanvas");
  return ctx;
}
