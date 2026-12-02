/* Ctrl+K: find any market, seller or article and put it on the board, or run a board command,
   without leaving the keyboard. Every command here also has a visible button elsewhere. */
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Building2, CornerDownLeft, Maximize2, Scale, Search, Spline, StickyNote, Store } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { api } from "../../lib/api";
import type { EntityExpand, EntityRef } from "../../lib/types";

export type PaletteCommand = { type: "note" } | { type: "fit" } | { type: "expand"; rel: string };

type Row = { key: string; group: string; icon: ReactNode; label: string; hint?: string; run: () => void };

const ICON = {
  market: <Store className="size-4" aria-hidden />,
  seller: <Building2 className="size-4" aria-hidden />,
  law: <Scale className="size-4" aria-hidden />,
};

export function CommandPalette({
  open,
  onOpenChange,
  expand,
  selectedTitle,
  onPick,
  onCommand,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expand: EntityExpand[];
  selectedTitle: string | null;
  onPick: (ref: EntityRef) => void;
  onCommand: (cmd: PaletteCommand) => void;
}) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setQ(text.trim()), 200);
    return () => window.clearTimeout(t);
  }, [text]);
  useEffect(() => {
    if (!open) {
      setText("");
      setQ("");
    }
  }, [open]);

  const search = useQuery({ queryKey: ["search", q], queryFn: () => api.radar.search(q), enabled: open && q.length >= 2, staleTime: 30_000 });

  const rows = useMemo<Row[]>(() => {
    const done = (f: () => void) => () => {
      onOpenChange(false);
      f();
    };
    const out: Row[] = [];
    const r = search.data;
    if (r && q.length >= 2) {
      const add = (group: string, items: EntityRef[], kind: "market" | "seller" | "law") =>
        items.forEach((it) =>
          out.push({ key: `${kind}:${it.ref}`, group, icon: ICON[kind], label: it.title, hint: it.subtitle, run: done(() => onPick(it)) }),
        );
      add("Bozorlar", r.markets, "market");
      add("Sotuvçilar", r.sellers, "seller");
      add("Moddalar", r.laws, "law");
    }
    const needle = q.toLowerCase();
    const cmds: Row[] = [
      { key: "cmd:note", group: "Buyruqlar", icon: <StickyNote className="size-4" aria-hidden />, label: "Yangi izoh", run: done(() => onCommand({ type: "note" })) },
      { key: "cmd:fit", group: "Buyruqlar", icon: <Maximize2 className="size-4" aria-hidden />, label: "Hammasini körsat", run: done(() => onCommand({ type: "fit" })) },
      ...expand
        .filter((x) => x.count > 0)
        .map((x) => ({
          key: `cmd:expand:${x.rel}`,
          group: selectedTitle ? `Kengaytiriş: ${selectedTitle}` : "Kengaytiriş",
          icon: <Spline className="size-4" aria-hidden />,
          label: x.label,
          hint: String(x.count),
          run: done(() => onCommand({ type: "expand", rel: x.rel })),
        })),
    ];
    out.push(...cmds.filter((c) => !needle || c.label.toLowerCase().includes(needle)));
    return out;
  }, [search.data, q, expand, selectedTitle, onPick, onCommand, onOpenChange]);

  useEffect(() => setActive(0), [rows.length, q]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(rows.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      rows[active]?.run();
    }
  };

  let lastGroup = "";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-night/40 backdrop-blur-[2px]" />
        <Dialog.Content
          className="fixed left-1/2 top-[12vh] z-[81] w-[min(640px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-[14px] bg-sheet shadow-[0_40px_90px_-30px_rgb(0_0_0/0.7)] ring-1 ring-black/10"
          onKeyDown={onKeyDown}
          aria-describedby={undefined}
        >
          <Dialog.Title className="sr-only">Qidiruv va buyruqlar</Dialog.Title>
          <div className="flex items-center gap-3 border-b border-rule px-4">
            <Search className="size-5 text-ink-faint" aria-hidden />
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Bozor, sotuvçi yoki modda: masalan «dizel», «13»…"
              aria-label="Qidiruv"
              className="h-14 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-faint"
            />
            {search.isFetching && <span className="text-[12px] text-ink-faint">qidirilmoqda…</span>}
          </div>
          <ul className="max-h-[56vh] overflow-y-auto py-2" role="listbox" aria-label="Natijalar">
            {q.length >= 2 && search.data && rows.every((r) => r.key.startsWith("cmd:")) && (
              <li className="px-4 py-3 text-[13.5px] text-ink-soft">«{q}» böyiça heç nima topilmadi.</li>
            )}
            {rows.map((r, i) => {
              const head = r.group !== lastGroup ? r.group : null;
              lastGroup = r.group;
              return (
                <li key={r.key} role="option" aria-selected={i === active}>
                  {head && <p className="px-4 pb-1 pt-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-ink-faint">{head}</p>}
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={r.run}
                    className={clsx(
                      "mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-[8px] px-3 py-2 text-left text-[14px]",
                      i === active ? "bg-cobalt text-white" : "text-ink",
                    )}
                  >
                    <span className={i === active ? "text-white" : "text-cobalt"}>{r.icon}</span>
                    <span className="min-w-0 flex-1 truncate">{r.label}</span>
                    {r.hint && <span className={clsx("truncate text-[12px]", i === active ? "text-white/75" : "text-ink-faint")}>{r.hint}</span>}
                    {i === active && <CornerDownLeft className="size-3.5 shrink-0" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-rule px-4 py-2 text-[12px] text-ink-faint">↑ ↓ tanlaş · Enter bajariş · Esc yopiş</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
