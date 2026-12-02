/* Cards on the investigation board, in the desk's family: night canvas, paper and seal colours.
   A card holds only a reference; its face is the entity's live facts (shared cache with the inspector). */
import { Handle, Position, useConnection } from "@xyflow/react";
import type { Node, NodeProps } from "@xyflow/react";
import clsx from "clsx";
import { Building2, CircleOff, FileText, Lightbulb, MapPin, Pin, Plus, Scale, Siren, Store, UserRound, UsersRound } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { CustomType, EntityKind } from "../../lib/types";
import { tilt } from "../board/layout";
import { useBoard } from "./context";
import { CUSTOM_LABEL, KIND_LABEL } from "./labels";
import { isMissing, useEntity } from "./useEntity";

function Ports() {
  const inProgress = useConnection((c) => c.inProgress);
  return (
    <>
      {/* the whole card is a drop target only while a string is being drawn */}
      <Handle
        type="target"
        position={Position.Left}
        className="!absolute !inset-0 !h-full !w-full !transform-none !rounded-[inherit] !border-0 !bg-transparent"
        style={{ pointerEvents: inProgress ? "all" : "none", opacity: 0 }}
      />
      <Handle type="source" position={Position.Right} className="desk-port" title="Tortib boşqa kartaga ip ulang">
        <Plus className="pointer-events-none size-3.5 text-night" strokeWidth={3} aria-hidden />
      </Handle>
    </>
  );
}

const FACE: Record<EntityKind, { icon: ReactNode; card: string; kicker: string }> = {
  market: {
    icon: <Store className="size-3.5" aria-hidden />,
    card: "bg-[#f4f1e8] text-[#1b2236] ring-black/10",
    kicker: "text-[#5b6478]",
  },
  seller: {
    icon: <Building2 className="size-3.5" aria-hidden />,
    card: "bg-[#13245a] text-white ring-white/15",
    kicker: "text-white/60",
  },
  signal: {
    icon: <Siren className="size-3.5" aria-hidden />,
    card: "bg-[#3a1420] text-white ring-[#ff6b5e]/40",
    kicker: "text-[#ffb3ac]",
  },
  law: {
    icon: <Scale className="size-3.5 text-saffron" aria-hidden />,
    card: "bg-[#0f2f5e] text-white ring-[#7da2f0]/40",
    kicker: "text-white/60",
  },
  cartel: {
    icon: <UsersRound className="size-3.5" aria-hidden />,
    card: "bg-[#2e1145] text-white ring-[#c084fc]/50",
    kicker: "text-[#e9d5ff]",
  },
};

export type EntityNodeData = { kind: EntityKind; ref: string; pinned: boolean };

export const EntityCard = memo(function EntityCard({ id, data, selected }: NodeProps<Node<EntityNodeData, "entity">>) {
  const board = useBoard();
  const q = useEntity(data.kind, data.ref);
  const face = FACE[data.kind];
  const dim = board.focus !== null && !board.focus.has(id);
  const e = q.data;
  const flagged = (e?.flags.length ?? 0) > 0 && data.kind !== "signal" && data.kind !== "cartel";
  const chip = e?.facts.find((f) => f.tone === "red") ?? (data.kind === "seller" ? e?.facts[0] : undefined);

  if (q.isError && isMissing(q.error)) {
    return (
      <div className="relative w-[240px] rounded-[12px] border-2 border-dashed border-white/25 bg-white/5 p-3.5 text-white/70">
        <Ports />
        <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wide">
          <CircleOff className="size-3.5" aria-hidden /> {KIND_LABEL[data.kind]} topilmadi
        </div>
        <p className="mt-1.5 text-[12.5px] leading-snug">Bu yozuv bazada endi yöq (masalan, simulyatsiya tozalangan). Kartani taxtadan olib taşlaş mumkin.</p>
      </div>
    );
  }

  return (
    <div className={clsx("group relative w-[240px] transition-opacity duration-300", dim && "opacity-30")}>
      <div
        className={clsx(
          "card-pin relative min-h-[86px] overflow-hidden rounded-[12px] p-3.5 ring-1 transition-shadow duration-200",
          face.card,
          selected
            ? "shadow-[0_0_0_3px_rgb(255_216_107/0.95),0_24px_50px_-18px_rgb(0_0_0/0.7)]"
            : flagged
              ? "shadow-[0_0_40px_-10px_rgb(255_107_94/0.55),0_18px_40px_-20px_rgb(0_0_0/0.7)]"
              : "shadow-[0_18px_40px_-20px_rgb(0_0_0/0.7)]",
        )}
        style={{ transform: `rotate(${data.pinned ? 0 : tilt(id) * 0.6}deg)` }}
      >
        {flagged && <span className="absolute inset-y-0 left-0 w-[5px] bg-[#ff6b5e]" aria-hidden />}
        <Ports />
        <div className={clsx("flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide", face.kicker)}>
          {face.icon}
          {KIND_LABEL[data.kind]}
          {data.pinned && <Pin className="ml-auto size-3.5 rotate-45 text-saffron" aria-label="Qotirilgan" />}
          {e?.synthetic && <span className="ml-auto rounded-full bg-black/10 px-1.5 text-[10px] normal-case tracking-normal">sintetik</span>}
        </div>
        <p className="mt-1.5 line-clamp-2 text-[14px] font-semibold leading-snug">{e?.title ?? (q.isPending ? "Yuklanmoqda…" : data.ref)}</p>
        {e?.subtitle && <p className={clsx("mt-0.5 truncate text-[12px]", face.kicker)}>{e.subtitle}</p>}
        {(chip || flagged) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {chip && (
              <span
                className={clsx(
                  "max-w-full truncate rounded-full px-2 py-0.5 text-[11.5px] font-semibold",
                  chip.tone === "red" ? "bg-[#ff6b5e]/20 text-[#d93a2b]" : "bg-black/10",
                  data.kind !== "market" && (chip.tone === "red" ? "text-[#ffb3ac]" : "text-white/80"),
                )}
                title={chip.label}
              >
                {chip.value}
              </span>
            )}
            {flagged && (
              <span className="rounded-full bg-[#ff6b5e] px-2 py-0.5 text-[11px] font-bold text-white">
                {e!.flags.length} belgi
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

const CUSTOM_ICON: Record<CustomType, ReactNode> = {
  person: <UserRound className="size-3.5" aria-hidden />,
  address: <MapPin className="size-3.5" aria-hidden />,
  document: <FileText className="size-3.5" aria-hidden />,
  fact: <Lightbulb className="size-3.5" aria-hidden />,
};

const CUSTOM_BAND: Record<CustomType, string> = {
  person: "bg-[#2a52b0]",
  address: "bg-[#0f9f8f]",
  document: "bg-[#8a6d3b]",
  fact: "bg-[#e0a100]",
};

export type CustomNodeData = { title: string; text: string; ctype: CustomType; pinned: boolean };

/** The inspector's own card: an index card with a coloured band by type, named in the right pane. */
export const CustomCard = memo(function CustomCard({ id, data, selected }: NodeProps<Node<CustomNodeData, "custom">>) {
  const board = useBoard();
  const dim = board.focus !== null && !board.focus.has(id);
  return (
    <div className={clsx("group relative w-[230px] transition-opacity duration-300", dim && "opacity-30")}>
      <div
        className={clsx(
          "relative min-h-[84px] overflow-hidden rounded-[6px] bg-[#fbfaf6] pb-3 text-[#1b2236]",
          selected ? "shadow-[0_0_0_3px_rgb(255_216_107/0.95),0_24px_50px_-18px_rgb(0_0_0/0.7)]" : "shadow-[0_18px_40px_-20px_rgb(0_0_0/0.7)]",
        )}
        style={{ transform: `rotate(${data.pinned ? 0 : tilt(id) * 0.8}deg)` }}
      >
        <span className={clsx("block h-1.5", CUSTOM_BAND[data.ctype])} aria-hidden />
        <Ports />
        <div className="px-3.5 pt-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#5b6478]">
            {CUSTOM_ICON[data.ctype]}
            {CUSTOM_LABEL[data.ctype]}
            {data.pinned && <Pin className="ml-auto size-3.5 rotate-45 text-[#c58a00]" aria-label="Qotirilgan" />}
          </div>
          <p className={clsx("mt-1 line-clamp-2 text-[14px] font-semibold leading-snug", !data.title && "text-[#9aa1b1]")}>
            {data.title || "Nomsiz: öngda yozing"}
          </p>
          {data.text && <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-[12px] leading-snug text-[#4b5366]">{data.text}</p>}
        </div>
        {/* ruled lines of an index card */}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-[repeating-linear-gradient(0deg,transparent,transparent_5px,rgb(42_82_176/0.08)_5px,rgb(42_82_176/0.08)_6px)]" aria-hidden />
      </div>
    </div>
  );
});

export type NoteNodeData = { text: string };

export const NoteCard = memo(function NoteCard({ id, data, selected }: NodeProps<Node<NoteNodeData, "note">>) {
  const board = useBoard();
  const [editing, setEditing] = useState(data.text === "");
  const [text, setText] = useState(data.text);
  const area = useRef<HTMLTextAreaElement>(null);
  const dim = board.focus !== null && !board.focus.has(id);
  // React Flow keeps a new card hidden until it is measured, so autoFocus alone misses it
  useEffect(() => {
    if (!editing) return;
    const t = window.setTimeout(() => area.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [editing]);
  return (
    <div className={clsx("relative w-[210px] transition-opacity duration-300", dim && "opacity-30")}>
      <div
        className={clsx(
          "relative min-h-[90px] rounded-[4px] bg-[#ffe58f] p-3 pt-4 text-[13px] leading-snug text-[#3a2f0b]",
          selected ? "shadow-[0_0_0_3px_rgb(255_255_255/0.9),0_20px_40px_-16px_rgb(0_0_0/0.7)]" : "shadow-[0_20px_40px_-18px_rgb(0_0_0/0.7)]",
        )}
        style={{ transform: `rotate(${tilt(id) * 1.5}deg)` }}
        onDoubleClick={() => setEditing(true)}
      >
        <span className="absolute -top-2 left-1/2 h-4 w-14 -translate-x-1/2 rotate-[-3deg] bg-white/50" aria-hidden />
        {editing ? (
          <textarea
            ref={area}
            value={text}
            placeholder="Izoh yozing…"
            aria-label="Izoh matni"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") (e.target as HTMLTextAreaElement).blur();
            }}
            onBlur={() => {
              setEditing(false);
              const t = text.trim();
              if (t) board.updateNote(id, t);
              else board.removeNote(id);
            }}
            className="nodrag nowheel h-24 w-full resize-none bg-transparent font-medium outline-none placeholder:text-[#3a2f0b]/50"
          />
        ) : (
          <p className="whitespace-pre-line font-medium" title="Tahrirlaş uçun ikki marta bosing">
            {data.text}
          </p>
        )}
      </div>
    </div>
  );
});

export const cardTypes = { entity: EntityCard, note: NoteCard, custom: CustomCard };
