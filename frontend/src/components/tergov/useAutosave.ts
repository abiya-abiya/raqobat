/* Saves a case the way a notebook does: the board 800 ms after the last change, title and status at once.
   Saves run one after another, each with the version the last one returned; a 409 means another tab
   saved a newer board: the caller gets this tab's unsaved board and the last agreed one, to merge them. */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "../../lib/api";
import type { Board, Case, CasePatch } from "../../lib/types";

export type SaveState = "saved" | "saving" | "error";
const DELAY = 800;
const RETRY = 5000; // after a failed save (network, server error) the board is sent again

export function useAutosave(initial: Case, onConflict: (local: Board | null, base: Board) => void, onSaved?: (c: Case) => void) {
  const id = initial.id;
  const version = useRef(initial.version);
  const savedBoard = useRef(JSON.stringify(initial.board));
  const pendingBoard = useRef<Board | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const conflictRef = useRef(onConflict);
  conflictRef.current = onConflict;
  const savedRef = useRef(onSaved);
  savedRef.current = onSaved;
  const [state, setState] = useState<SaveState>("saved");
  const flushRef = useRef<() => Promise<void>>(() => Promise.resolve());

  const send = useCallback(
    (fields: Omit<CasePatch, "version">) => {
      setState("saving");
      chain.current = chain.current.then(async () => {
        try {
          const c = await api.radar.patchCase(id, { ...fields, version: version.current });
          version.current = c.version;
          if (fields.board) savedBoard.current = JSON.stringify(fields.board);
          setState(pendingBoard.current ? "saving" : "saved");
          savedRef.current?.(c);
        } catch (e) {
          if (e instanceof ApiError && e.status === 409) {
            const local = pendingBoard.current ?? fields.board ?? null;
            pendingBoard.current = null;
            window.clearTimeout(timer.current);
            conflictRef.current(local, JSON.parse(savedBoard.current) as Board);
            setState("saved");
          } else {
            setState("error");
            // keep the unsaved board and try again, unless a newer edit is already queued (it carries this one)
            if (fields.board && !pendingBoard.current) {
              pendingBoard.current = fields.board;
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => void flushRef.current(), RETRY);
            }
          }
        }
      });
      return chain.current;
    },
    [id],
  );

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const b = pendingBoard.current;
    pendingBoard.current = null;
    if (b && JSON.stringify(b) !== savedBoard.current) void send({ board: b });
    return chain.current;
  }, [send]);
  flushRef.current = flush;

  /** Queue the board; it is sent once the inspector pauses. */
  const saveBoard = useCallback(
    (b: Board) => {
      if (JSON.stringify(b) === savedBoard.current) return;
      pendingBoard.current = b;
      setState("saving");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, DELAY);
    },
    [flush],
  );

  /** After a reload from the server: the new state is the saved one. */
  const reset = useCallback((c: Case) => {
    version.current = c.version;
    savedBoard.current = JSON.stringify(c.board);
    pendingBoard.current = null;
    window.clearTimeout(timer.current);
    setState("saved");
  }, []);

  // leaving the page still saves the last change
  useEffect(() => () => void flush(), [flush]);
  useEffect(() => {
    const before = () => flush();
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [flush]);

  /** Send any waiting change now; resolves once everything queued is saved. */
  return { state, saveBoard, save: send, reset, flush };
}
