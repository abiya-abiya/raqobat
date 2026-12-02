/* The inspector's open investigations. A case starts from a market, seller or signal ("Tergov boşlaş"),
   so the empty state points back to the radar rather than offering a blank board. */
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ChevronRight, FolderSearch, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { RadarHeader } from "../components/radar/RadarHeader";
import { CartelLine } from "../components/tergov/CartelPanel";
import { STATUS_LABEL, STATUS_TONE } from "../components/tergov/labels";
import { useStartCase } from "../components/tergov/useStartCase";
import { Button, EmptyState, ErrorNote, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { formatDateTime } from "../lib/format";

const SHOWN = 6;

/** Groups of sellers in one market at one price: each can open a case with its members already on the board. */
function PossibleCartels() {
  const q = useQuery({ queryKey: ["cartels", 30], queryFn: () => api.radar.cartels(undefined, 30), staleTime: 60_000 });
  const { start, pendingRef } = useStartCase();
  const items = q.data?.items ?? [];
  if (q.isPending || q.isError || items.length === 0) return null;
  return (
    <section className="mt-8" aria-labelledby="cartels-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="cartels-h" className="flex items-center gap-2 font-serif text-[20px] font-semibold">
          <UsersRound className="size-5 text-[#9333ea]" aria-hidden /> Ehtimoliy kartellar
        </h2>
        <p className="text-[13px] text-ink-faint">
          {items.length} guruh · bir bozorda 3+ sotuvçi narxi ±0,5% içida · 19-modda böyiça belgi, isbot emas
        </p>
      </div>
      <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.slice(0, SHOWN).map((g) => (
          <li key={g.ref} className="flex flex-col rounded-[var(--radius-panel)] border border-rule bg-sheet p-4">
            <Link to={`/radar/bozor/${g.market.code}`} className="text-[15px] font-semibold hover:underline">
              {g.market.title}
            </Link>
            <div className="mt-1 flex-1">
              <CartelLine g={g} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button size="sm" variant="outline" disabled={pendingRef !== undefined} onClick={() => start("cartel", g.ref, ["members", "market"])}>
                {pendingRef === g.ref ? "Oçilmoqda…" : "Tergov boşlaş"}
              </Button>
              <Link to={`/radar/bozor/${encodeURIComponent(g.market.code)}?tab=kuzatuv`} className="text-[13px] font-medium text-cobalt hover:underline">
                Kuzatuvda köriş
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {items.length > SHOWN && (
        <p className="mt-2 text-[13px] text-ink-faint">Qolgan {items.length - SHOWN} guruh: tergov stolidagi «Kartellar» bölimida.</p>
      )}
    </section>
  );
}

export function CasesPage() {
  const q = useQuery({ queryKey: ["cases"], queryFn: api.radar.cases });
  return (
    <>
      <RadarHeader
        title="Tergov işlari"
        lead="Har bir iş: taxtadagi bozorlar, sotuvçilar, signallar va moddalar, ular orasidagi iplar va izohlaringiz. Iş öz-özidan saqlanadi."
      />
      {q.isPending ? (
        <Spinner className="size-6" />
      ) : q.isError ? (
        <ErrorNote error={q.error} />
      ) : q.data.length === 0 ? (
        <section className="rounded-[var(--radius-panel)] border border-rule bg-sheet">
          <EmptyState
            icon={<FolderSearch className="size-7" aria-hidden />}
            title="Hali tergov işi yöq"
            action={
              <Link to="/radar">
                <Button variant="primary">Bozor radariga öting</Button>
              </Link>
            }
          >
            Iş bozor, sotuvçi yoki signal sahifasidagi «Tergov boşlaş» tugmasidan oçiladi. Taxtaga birinçi karta tuşadi,
            keyin uni kengaytirib, boğlanişlarni ketma-ket oçasiz.
          </EmptyState>
        </section>
      ) : (
        <ul className="divide-y divide-rule overflow-hidden rounded-[var(--radius-panel)] border border-rule bg-sheet">
          {q.data.map((c) => (
            <li key={c.id}>
              <Link to={`/tergov/${c.id}`} className="group flex items-center gap-4 px-5 py-4 hover:bg-porcelain/50">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-ink-faint tnum">#{c.id}</span>
                    <span className="truncate text-[15.5px] font-semibold">{c.title}</span>
                    {c.synthetic && (
                      <span className="rounded-full border border-rule px-2 py-0.5 text-[11.5px] text-ink-faint">sintetik</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[13px] text-ink-soft">
                    Taxtada {c.size} ta karta · yangilandi {formatDateTime(c.updated_at)}
                  </p>
                </div>
                <span className={clsx("rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium", STATUS_TONE[c.status])}>
                  {STATUS_LABEL[c.status]}
                </span>
                <ChevronRight className="size-4 text-ink-faint group-hover:text-ink" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <PossibleCartels />
    </>
  );
}
