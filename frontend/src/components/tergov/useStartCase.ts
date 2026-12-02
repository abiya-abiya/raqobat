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
    mutationFn: (first: { kind: EntityKind; ref: string; with?: string[] }) => api.radar.createCase(first),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ["cases"] });
      navigate(`/tergov/${c.id}`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Iş oçilmadi"),
  });
  return {
    /** `withRels`: the first card's relations to seed the board with, e.g. a cartel's members and market */
    start: (kind: EntityKind, ref: string, withRels?: string[]) => m.mutate({ kind, ref, with: withRels }),
    pending: m.isPending,
    pendingRef: m.isPending ? m.variables?.ref : undefined,
  };
}
