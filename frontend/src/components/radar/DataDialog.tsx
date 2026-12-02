/* What the local database holds, and the optional load of older UZEX deal pages. Pages always read
   from the database; the load is the only thing here that goes to the exchange, and only when asked. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DatabaseZap, Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../../lib/api";
import type { DataRange } from "../../lib/types";
import { formatDate } from "../../lib/format";
import { DialogShell } from "../LibraryDialogs";
import { Button, ErrorNote, Field, Select } from "../ui";

const PAGES = [5, 10, 20, 40];

function RangeRow({ label, r, unit }: { label: string; r: DataRange; unit: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-[13.5px] font-medium">{label}</dt>
      <dd className="text-right text-[13px] text-ink-soft tnum">
        {r.count ? (
          <>
            {r.count.toLocaleString("ru-RU")} {unit} · {r.days} savdo kuni
            <span className="block text-[12px] text-ink-faint">
              {formatDate(r.first!)} – {formatDate(r.last!)}
            </span>
          </>
        ) : (
          "hali yöq"
        )}
      </dd>
    </div>
  );
}

export function DataDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  const [pages, setPages] = useState(20);
  const q = useQuery({
    queryKey: ["radar", "backfill"],
    queryFn: api.radar.backfill,
    enabled: open,
    refetchInterval: (query) => (query.state.data?.state === "running" ? 2000 : false),
  });
  const start = useMutation({
    mutationFn: () => api.radar.startBackfill(pages),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["radar", "backfill"] }),
  });
  const b = q.data;
  const running = b?.state === "running";

  // when a load finishes, every radar page re-reads the database
  const was = useRef(running);
  useEffect(() => {
    if (was.current && b && !running) {
      void qc.invalidateQueries({ queryKey: ["radar"] });
      void qc.invalidateQueries({ queryKey: ["cartels"] });
      if (b.state === "done") toast.success(`Tarix yuklandi: ${b.deals_added} ta yangi bitim`);
    }
    was.current = running;
  }, [running, b, qc]);

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Maʼlumotlar bazasi"
      description="Radar hamma narsani lokal bazadan öqiydi: davr almaşganda maʼlumot internetdan emas, bazadan olinadi. Birjadan eski bitimlarni yuklaş ixtiyoriy."
    >
      <div className="flex flex-col gap-5">
        {b && (
          <dl className="divide-y divide-rule rounded-[10px] border border-rule px-4">
            <RangeRow label="Lotlar (takliflar)" r={b.data.lots} unit="lot" />
            <RangeRow label="Bitimlar" r={b.data.deals} unit="bitim" />
          </dl>
        )}
        <p className="text-[12.5px] leading-snug text-ink-faint">
          Lotlar har kuni kollektor orqali yiğiladi, birja eski lotlarni körsatmaydi. Bitimlar röyxatining eski sahifalarini esa yuklaş mumkin:
          har sahifa 500 bitim, sahifalar orasida 6 soniya tanaffus.
        </p>
        <Field label="Neça sahifa yuklansin" htmlFor="bf-pages">
          <Select id="bf-pages" value={pages} onChange={(e) => setPages(Number(e.target.value))} disabled={running}>
            {PAGES.filter((n) => !b || n <= b.max_pages).map((n) => (
              <option key={n} value={n}>
                {n} sahifa · {(n * 500).toLocaleString("ru-RU")} tagaça bitim
              </option>
            ))}
          </Select>
        </Field>
        {running && b && (
          <div aria-live="polite">
            <div className="h-2 overflow-hidden rounded-full bg-porcelain">
              <div className="h-full rounded-full bg-cobalt transition-[width]" style={{ width: `${Math.round((b.pages_done / Math.max(1, b.pages_total)) * 100)}%` }} />
            </div>
            <p className="mt-1.5 text-[12.5px] text-ink-soft tnum">
              {b.pages_done} / {b.pages_total} sahifa · {b.deals_added} ta yangi bitim
            </p>
          </div>
        )}
        {b?.state === "error" && (
          <p className="rounded-[8px] bg-carmine-50 px-3 py-2 text-[12.5px] text-carmine">
            Yuklaş töxtadi{b.error === "interrupted" ? ": server qayta işga tuşgan" : `: ${b.error}`}. Yuklangan qismi bazada qoldi.
          </p>
        )}
        {b?.state === "done" && !running && (
          <p className="text-[12.5px] text-ink-soft">
            Oxirgi yuklaş: {b.pages_done} sahifa, {b.deals_added} ta yangi bitim{b.finished_at ? `, ${formatDate(b.finished_at)}` : ""}.
          </p>
        )}
        <ErrorNote error={start.error} />
        <div className="flex justify-end border-t border-rule pt-5">
          <Button
            variant="primary"
            loading={start.isPending || running}
            disabled={running}
            icon={<Download className="size-4" aria-hidden />}
            onClick={() => start.mutate()}
          >
            {running ? "Yuklanmoqda…" : "Birjadan tarixni yuklaş"}
          </Button>
        </div>
      </div>
    </DialogShell>
  );
}

export const DataIcon = DatabaseZap;
