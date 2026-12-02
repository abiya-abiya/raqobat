import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../../lib/api";
import type { EntityKind } from "../../lib/types";

/** Open a new case with one object on the board and go to it. */
export function useStartCase() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (first: { kind: EntityKind; ref: string }) => api.radar.createCase(first),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ["cases"] });
      navigate(`/tergov/${c.id}`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Iş oçilmadi"),
  });
  return { start: (kind: EntityKind, ref: string) => m.mutate({ kind, ref }), pending: m.isPending };
}
