import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import type { EntityKind } from "../../lib/types";

/** One entity's facts; shared by the card on the board and the inspector card. A 404 is not retried:
    the entity is gone (a cleared simulation), and the card says so. */
export function useEntity(kind: EntityKind, ref: string, enabled = true) {
  return useQuery({
    queryKey: ["entity", kind, ref],
    queryFn: () => api.radar.entity(kind, ref),
    staleTime: 60_000,
    enabled,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 1,
  });
}

export const isMissing = (e: unknown) => e instanceof ApiError && e.status === 404;
