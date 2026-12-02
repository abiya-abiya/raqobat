/* The radar pages' header: a back link, the title, one line of context and the page's actions,
   on the page itself rather than in a night band, so the work starts above the fold. */
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function RadarHeader({
  back,
  title,
  lead,
  meta,
  actions,
}: {
  back?: { to: string; label: string };
  title: ReactNode;
  lead?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="no-print mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-faint hover:text-ink">
            <ArrowLeft className="size-3.5" aria-hidden /> {back.label}
          </Link>
        )}
        <h1 className="font-serif text-[30px] font-semibold leading-tight tracking-[-0.01em] sm:text-[34px]">{title}</h1>
        {lead && <p className="mt-1.5 max-w-[72ch] text-[14.5px] leading-relaxed text-ink-soft">{lead}</p>}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
