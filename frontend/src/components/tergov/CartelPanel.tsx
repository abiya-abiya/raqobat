/* "Kartellar": groups of sellers in one market whose prices sit within 0.5% of each other on a trading day.
   A sign to look at, never a finding: the same price can also be the exchange start price or a regulated one. */
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Check, GripVertical, PlayCircle, Search, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useMemo, useState } from "react";
import { api } from "../../lib/api";
import type { Board, Cartel } from "../../lib/types";
import { full } from "../charts/scale";
import { CARTEL_PERIODS, PeriodPicker } from "../radar/PeriodPicker";
import { Spinner } from "../ui";
import { dragProps } from "./dnd";

const pct = (x: number) => `${String(Math.round(x * 1000) / 10).replace(".", ",")}%`;

export function CartelLine({ g }: { g: Cartel }) {
  const names = g.members.map((m) => m.name);
  return (
    <>
      <p className="text-[12px] text-ink-soft">
        {g.members.length} sotuvçi · uluş {pct(g.share)} · {g.days} / {g.window_days} kun bir narxda
        {g.moved_together > 0 && <span className="font-semibold text-carmine"> · {g.moved_together} marta birga özgardi</span>}
        {g.price !== null && (
          <>
            {" "}
            · <span className="tnum">{full(g.price)}</span> söm{g.market.unit ? ` / ${g.market.unit}` : ""}
          </>
        )}
      </p>
      <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-ink-faint">
        {names.slice(0, 3).join(", ")}
        {names.length > 3 ? ` va yana ${names.length - 3}` : ""}
      </p>
      {g.regulated && (
        <p className="mt-1 inline-flex rounded-full border border-rule px-2 py-0.5 text-[11.5px] font-medium text-ink-soft" title={g.regulated_note}>
          Narxi tartibga solingan bozor
        </p>
      )}
    </>
  );
}

export function CartelPanel({ board, onPut }: { board: Board; onPut: (ref: string) => void }) {
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ["cartels", days], queryFn: () => api.radar.cartels(undefined, days), staleTime: 60_000, placeholderData: (p) => p });
  const [filter, setFilter] = useState("");
  const onBoard = useMemo(() => new Set(board.nodes.filter((n) => n.kind === "cartel").map((n) => n.ref)), [board.nodes]);
  const items = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const all = q.data?.items ?? [];
    return f ? all.filter((g) => g.market.title.toLowerCase().includes(f) || g.members.some((m) => m.name.toLowerCase().includes(f))) : all;
  }, [q.data, filter]);

  return (
    <div className="flex flex-col gap-3 p-4">
      <p className="text-[12.5px] leading-snug text-ink-soft">
        Bir bozorda bir kunda 3 va undan ortiq sotuvçining narxi ±0,5% içida. 19-modda böyiça belgi, isbot emas.
      </p>
      <PeriodPicker value={days} options={CARTEL_PERIODS} onChange={setDays} label="Oxirgi" />
      <label className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Bozor yoki sotuvçi…"
          aria-label="Kartellarni süzgiş"
          className="h-9 w-full rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet pl-8 pr-2 text-[13.5px] outline-none focus:border-cobalt"
        />
      </label>
      {q.isPending ? (
        <Spinner className="size-5" />
      ) : items.length === 0 ? (
        <p className="text-[12.5px] text-ink-faint">Mos guruh topilmadi.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((g) => {
            const here = onBoard.has(g.ref);
            return (
              <li key={g.ref}>
                <div
                  {...dragProps({ type: "cartel", ref: g.ref })}
                  className="group cursor-grab rounded-[10px] border border-rule bg-sheet p-2.5 hover:border-[#c084fc] active:cursor-grabbing"
                  title="Taxtaga sudrab qöying"
                >
                  <div className="flex items-start gap-2">
                    <GripVertical className="mt-0.5 size-3.5 shrink-0 text-ink-faint/60" aria-hidden />
                    <UsersRound className="mt-0.5 size-4 shrink-0 text-[#9333ea]" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-semibold leading-snug">{g.market.title}</p>
                      <CartelLine g={g} />
                      {g.all_sellers && !g.regulated && (
                        <p className="mt-1 text-[11.5px] text-ink-faint">Bozordagi barça sotuvçilar: narx tartibga solingan bölişi mumkin.</p>
                      )}
                    </div>
                  </div>
                  <Link
                    to={`/radar/bozor/${encodeURIComponent(g.market.code)}?tab=kuzatuv`}
                    target="_blank"
                    className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-cobalt hover:underline"
                  >
                    <PlayCircle className="size-3.5" aria-hidden /> Kuzatuvda köriş
                  </Link>
                  <button
                    type="button"
                    onClick={() => onPut(g.ref)}
                    className={clsx(
                      "mt-2 inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-[var(--radius-ctl)] text-[12.5px] font-semibold",
                      here ? "bg-porcelain text-ink-soft" : "bg-[#2e1145] text-white hover:brightness-125",
                    )}
                  >
                    {here ? (
                      <>
                        <Check className="size-3.5" aria-hidden /> Taxtada: körsatiş
                      </>
                    ) : (
                      "Taxtaga qöyiş"
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
