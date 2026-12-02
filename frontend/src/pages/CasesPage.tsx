/* The inspector's open investigations. A case starts from a market, seller or signal ("Tergov boşlaş"),
   so the empty state points back to the radar rather than offering a blank board. */
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ChevronRight, FolderSearch } from "lucide-react";
import { Link } from "react-router-dom";
import { RadarHeader } from "../components/radar/RadarHeader";
import { STATUS_LABEL, STATUS_TONE } from "../components/tergov/labels";
import { Button, EmptyState, ErrorNote, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { formatDateTime } from "../lib/format";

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
    </>
  );
}
