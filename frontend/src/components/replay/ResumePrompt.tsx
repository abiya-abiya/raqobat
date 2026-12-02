/* Opening a market or the wall again, without a sitting in the link: if an unfinished sitting of the same thing
   is in the history, offer to go on from the day it stopped. */
import { useQuery } from "@tanstack/react-query";
import { History, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { formatDate, formatDateTime } from "../../lib/format";
import type { WatchSession } from "../../lib/types";
import { Button } from "../ui";
import { resumeUrl } from "./session";

/** The newest sitting of this market (or the wall) that the tape has not run to the end of. */
export function lastUnfinished(list: readonly WatchSession[], scope: WatchSession["scope"], code: string, demo: boolean): WatchSession | null {
  return (
    list.find(
      (s) => s.scope === scope && s.demo === demo && (scope === "wall" || s.market_code === code) && s.total_days > 1 && s.furthest_index < s.total_days - 1 && s.day_index > 0,
    ) ?? null
  );
}

export function ResumePrompt({ scope, code = "", demo }: { scope: WatchSession["scope"]; code?: string; demo: boolean }) {
  const q = useQuery({ queryKey: ["radar", "sessions"], queryFn: api.radar.sessions, staleTime: 30_000 });
  const s = q.data ? lastUnfinished(q.data, scope, code, demo) : null;
  if (!s) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[var(--radius-panel)] border border-cobalt/30 bg-cobalt/5 px-4 py-2.5 text-[13.5px]">
      <History className="size-4 text-cobalt" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="font-semibold">Oldingi kuzatuv töxtagan joyi bor:</span> {s.day ? formatDate(s.day) : "—"}, {s.day_index + 1}/{s.total_days}-kun
        <span className="text-ink-faint"> · {s.period_days} kunlik · {formatDateTime(s.updated_at)}</span>
      </span>
      <Link to={resumeUrl(s)}>
        <Button size="sm" variant="primary" icon={<Play className="size-4" aria-hidden />}>
          Davom ettiriş
        </Button>
      </Link>
    </div>
  );
}
