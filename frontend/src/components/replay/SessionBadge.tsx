/* Where the sitting stands: a small mark next to the player that it is in the history, with a way there. */
import { Check, CloudOff, History, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import type { SaveStatus } from "./session";

export function SessionBadge({ id, status }: { id: number | null; status: SaveStatus }) {
  const icon =
    status === "saving" ? (
      <Loader2 className="size-3.5 animate-spin" aria-hidden />
    ) : status === "error" ? (
      <CloudOff className="size-3.5 text-carmine" aria-hidden />
    ) : id !== null ? (
      <Check className="size-3.5 text-turquoise" aria-hidden />
    ) : (
      <History className="size-3.5" aria-hidden />
    );
  const text =
    status === "error"
      ? "Saqlanmadi, qayta urinadi"
      : id === null
        ? "Boşlang: kuzatuv tarixga yoziladi"
        : status === "saving"
          ? "Saqlanmoqda"
          : `Tarixda saqlandi · #${id}`;
  return (
    <Link
      to="/radar/kuzatuv/tarix"
      className="inline-flex items-center gap-1.5 rounded-full border border-rule px-2.5 py-1 text-[12px] font-medium text-ink-soft hover:border-ink-faint hover:text-ink"
      aria-live="polite"
    >
      {icon}
      {text}
    </Link>
  );
}
