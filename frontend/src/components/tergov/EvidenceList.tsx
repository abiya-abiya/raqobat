/* The left pane: what is on the board, by kind. A click selects the card and brings it into view,
   so a large board never needs hunting. */
import clsx from "clsx";
import { StickyNote } from "lucide-react";
import type { Board, BoardKind, BoardNode } from "../../lib/types";
import { CUSTOM_LABEL, KIND_PLURAL } from "./labels";
import { useEntity } from "./useEntity";

const ORDER: BoardKind[] = ["cartel", "market", "seller", "signal", "law", "custom"];

function Item({ node, active, onFocus }: { node: BoardNode; active: boolean; onFocus: (id: string) => void }) {
  const q = useEntity(node.kind, node.ref);
  const flagged = (q.data?.flags.length ?? 0) > 0 && node.kind !== "signal";
  const title =
    node.kind === "custom" ? `${CUSTOM_LABEL[node.ctype ?? "fact"]}: ${node.title || "nomsiz"}` : (q.data?.title ?? (q.isError ? "topilmadi" : "…"));
  return (
    <li>
      <button
        type="button"
        onClick={() => onFocus(node.id)}
        className={clsx(
          "flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left text-[13px] leading-snug",
          active ? "bg-cobalt/10 font-semibold text-ink" : "text-ink-soft hover:bg-porcelain hover:text-ink",
        )}
      >
        <span className={clsx("size-2 shrink-0 rounded-full", flagged ? "bg-[#ff6b5e]" : "bg-rule-strong")} aria-hidden />
        <span className="line-clamp-2">{title}</span>
      </button>
    </li>
  );
}

export function EvidenceList({ board, selected, onFocus }: { board: Board; selected: string | null; onFocus: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-4 p-4">
      <p className="text-[12.5px] text-ink-faint">
        Taxtada {board.nodes.length} karta, {board.strings.length} ip, {board.notes.length} izoh
      </p>
      {ORDER.map((kind) => {
        const items = board.nodes.filter((n) => n.kind === kind);
        if (!items.length) return null;
        return (
          <section key={kind}>
            <h3 className="mb-1 flex items-center justify-between px-2 text-[12px] font-semibold uppercase tracking-wide text-ink-faint">
              {KIND_PLURAL[kind]} <span className="tnum">{items.length}</span>
            </h3>
            <ul>
              {items.map((n) => (
                <Item key={n.id} node={n} active={n.id === selected} onFocus={onFocus} />
              ))}
            </ul>
          </section>
        );
      })}
      {board.notes.length > 0 && (
        <section>
          <h3 className="mb-1 flex items-center justify-between px-2 text-[12px] font-semibold uppercase tracking-wide text-ink-faint">
            Izohlar <span className="tnum">{board.notes.length}</span>
          </h3>
          <ul>
            {board.notes.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => onFocus(n.id)}
                  className={clsx(
                    "flex w-full items-start gap-2 rounded-[8px] px-2 py-1.5 text-left text-[13px] leading-snug",
                    n.id === selected ? "bg-saffron/20 text-ink" : "text-ink-soft hover:bg-porcelain hover:text-ink",
                  )}
                >
                  <StickyNote className="mt-0.5 size-3.5 shrink-0 text-saffron" aria-hidden />
                  <span className="line-clamp-2">{n.text || "Böş izoh"}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
