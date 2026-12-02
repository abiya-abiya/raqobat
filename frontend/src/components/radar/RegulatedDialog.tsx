/* The inspector marks a market whose price the state fixes or caps: one price there is no sign of
   collusion, so its possible cartels go last and carry no article 19 sign. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Landmark } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../lib/api";
import type { RadarMarketRow } from "../../lib/types";
import { DialogShell } from "../LibraryDialogs";
import { Button, ErrorNote, Field } from "../ui";

export function RegulatedButton({ market }: { market: RadarMarketRow }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(market.regulated);
  const [note, setNote] = useState(market.regulated_note);
  const save = useMutation({
    mutationFn: () => api.radar.setRegulated(market.code, on, note.trim()),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["radar"] });
      void qc.invalidateQueries({ queryKey: ["cartels"] });
      void qc.invalidateQueries({ queryKey: ["entity"] });
      toast.success(on ? "Bozor tartibga solingan narxli deb belgilandi" : "Belgi olib taşlandi");
      setOpen(false);
    },
  });
  return (
    <>
      <Button
        variant={market.regulated ? "outline" : "ghost"}
        size="sm"
        icon={<Landmark className="size-4" aria-hidden />}
        onClick={() => {
          setOn(market.regulated);
          setNote(market.regulated_note);
          setOpen(true);
        }}
        title={market.regulated ? market.regulated_note || "Narxi tartibga solinadi" : undefined}
      >
        {market.regulated ? "Narxi tartibga solinadi" : "Narx tartibi"}
      </Button>
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        title="Tartibga solingan narx"
        description="Narxni davlat belgilasa yoki çeklasa, sotuvçilarning bir xil narxi kelişuv belgisi emas. Belgilangan bozordagi ehtimoliy kartellar röyxat oxiriga tuşadi va 19-modda belgisi çiqmaydi."
      >
        <div className="flex flex-col gap-4">
          <label className="flex items-center gap-2.5 text-[14px] font-medium">
            <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-4 accent-cobalt" />
            Bu bozorda narx tartibga solinadi
          </label>
          <Field label="Asos" hint="Qaror, buyruq yoki boşqa manba: tekşiruvçi uni keyin topa olişi uçun" htmlFor="reg-note">
            <textarea
              id="reg-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={!on}
              rows={3}
              maxLength={300}
              className="w-full resize-y rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-3 py-2 text-[14px] outline-none focus:border-cobalt disabled:opacity-50"
            />
          </Field>
          <ErrorNote error={save.error} />
          <div className="flex justify-end border-t border-rule pt-4">
            <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>
              Saqlaş
            </Button>
          </div>
        </div>
      </DialogShell>
    </>
  );
}
