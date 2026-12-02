import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import type { BoardKind, EntityKind } from "../../lib/types";

/** One entity's facts; shared by the card on the board and the inspector card. A 404 is not retried:
    the entity is gone (a cleared simulation), and the card says so. Own cards have no entity. */
export function useEntity(kind: BoardKind, ref: string, enabled = true) {
  return useQuery({
    queryKey: ["entity", kind, ref],
    queryFn: () => api.radar.entity(kind as EntityKind, ref),
    staleTime: 60_000,
    enabled: enabled && kind !== "custom",
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 1,
  });
}

export const isMissing = (e: unknown) => e instanceof ApiError && e.status === 404;
