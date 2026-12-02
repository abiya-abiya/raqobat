/* "Qöşiş": everything that can go on the board, ready to be dragged to a spot or clicked in beside the
   selected card. Own cards first, as on a real evidence wall; then search over the radar's data. */
import { useQuery } from "@tanstack/react-query";
import { Building2, FileText, GripVertical, Lightbulb, MapPin, Scale, Search, Store, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api } from "../../lib/api";
import type { CustomType, EntityRef } from "../../lib/types";
import { dragProps } from "./dnd";
import type { DropPayload } from "./dnd";
import { CUSTOM_HINT, CUSTOM_LABEL } from "./labels";

const CUSTOM_ICON: Record<CustomType, ReactNode> = {
  person: <UserRound className="size-4" aria-hidden />,
  address: <MapPin className="size-4" aria-hidden />,
  document: <FileText className="size-4" aria-hidden />,
  fact: <Lightbulb className="size-4" aria-hidden />,
};

const KIND_ICON = {
  market: <Store className="size-4" aria-hidden />,
  seller: <Building2 className="size-4" aria-hidden />,
  law: <Scale className="size-4" aria-hidden />,
};

function Row({ payload, icon, title, sub, onAdd }: { payload: DropPayload; icon: ReactNode; title: string; sub?: string; onAdd: (p: DropPayload) => void }) {
  return (
    <li>
      <button
        type="button"
        {...dragProps(payload)}
        onClick={() => onAdd(payload)}
        title="Taxtaga sudrab qöying yoki bosing"
        className="group flex w-full cursor-grab items-center gap-2 rounded-[8px] px-2 py-1.5 text-left hover:bg-porcelain active:cursor-grabbing"
      >
        <GripVertical className="size-3.5 shrink-0 text-ink-faint/60 group-hover:text-ink-faint" aria-hidden />
        <span className="shrink-0 text-cobalt">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[13px] font-medium leading-snug text-ink">{title}</span>
          {sub && <span className="block truncate text-[11.5px] text-ink-faint">{sub}</span>}
        </span>
      </button>
    </li>
  );
}

export function AddPanel({ onAdd }: { onAdd: (p: DropPayload) => void }) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setQ(text.trim()), 200);
    return () => window.clearTimeout(t);
  }, [text]);
  const search = useQuery({ queryKey: ["search", q], queryFn: () => api.radar.search(q), enabled: q.length >= 2, staleTime: 30_000 });

  const group = (title: string, items: EntityRef[], kind: "market" | "seller" | "law") =>
    items.length > 0 && (
      <section key={kind}>
        <h3 className="mb-1 px-2 text-[12px] font-semibold uppercase tracking-wide text-ink-faint">{title}</h3>
        <ul>
          {items.map((it) => (
            <Row key={it.ref} payload={{ type: "entity", item: it }} icon={KIND_ICON[kind]} title={it.title} sub={it.subtitle} onAdd={onAdd} />
          ))}
        </ul>
      </section>
    );

  return (
    <div className="flex flex-col gap-4 p-4">
      <section>
        <h3 className="mb-1.5 px-1 text-[12px] font-semibold uppercase tracking-wide text-ink-faint">Öz kartangiz</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(CUSTOM_LABEL) as CustomType[]).map((t) => (
            <button
              key={t}
              type="button"
              {...dragProps({ type: "custom", ctype: t })}
              onClick={() => onAdd({ type: "custom", ctype: t })}
              title={`${CUSTOM_LABEL[t]}: ${CUSTOM_HINT[t]}`}
              className="flex cursor-grab flex-col items-start gap-0.5 rounded-[8px] border border-rule-strong bg-sheet px-2.5 py-2 text-left hover:border-cobalt hover:bg-cobalt/5 active:cursor-grabbing"
            >
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                <span className="text-cobalt">{CUSTOM_ICON[t]}</span>
                {CUSTOM_LABEL[t]}
              </span>
              <span className="text-[11px] leading-tight text-ink-faint">{CUSTOM_HINT[t]}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Bozor, sotuvçi, modda…"
            aria-label="Taxtaga qöşiş uçun qidiruv"
            className="h-9 w-full rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet pl-8 pr-2 text-[13.5px] outline-none focus:border-cobalt"
          />
        </label>
        {q.length < 2 ? (
          <p className="px-1 text-[12.5px] leading-snug text-ink-faint">Kamida 2 harf yozing. Topilganini taxtaning kerakli joyiga sudrab qöying yoki bosing.</p>
        ) : search.data ? (
          search.data.markets.length + search.data.sellers.length + search.data.laws.length === 0 ? (
            <p className="px-1 text-[12.5px] text-ink-soft">«{q}» böyiça heç nima topilmadi.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {group("Bozorlar", search.data.markets, "market")}
              {group("Sotuvçilar", search.data.sellers, "seller")}
              {group("Moddalar", search.data.laws, "law")}
            </div>
          )
        ) : (
          <p className="px-1 text-[12.5px] text-ink-faint">Qidirilmoqda…</p>
        )}
      </section>
    </div>
  );
}
