/* Cards for the inspector's desk. Selecting a card shows its toolbar. Any card links to any other:
   drag from the yellow port on its right edge, or press "Ulaş" and click the other card. While a
   string is being drawn the whole card accepts it. */
import { Handle, NodeToolbar, Position, useConnection } from "@xyflow/react";
import type { Node, NodeProps } from "@xyflow/react";
import clsx from "clsx";
import {
  Building2,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Crosshair,
  FileText,
  Library,
  Link2,
  Plus,
  RotateCcw,
  Scale,
  Scissors,
  Spline,
  StickyNote,
  Store,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { memo, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { SEVERITY_LABEL, SEVERITY_TONE } from "../../lib/labels";
import type { Decision, Severity } from "../../lib/types";
import { tilt } from "../board/layout";
import { useDesk } from "./context";

/* ------------------------------------------------------------------ shared */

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
      <Handle type="source" position={Position.Right} className="desk-port" title="Tortib boşqa kartaga ulang">
        <Plus className="pointer-events-none size-3.5 text-night" strokeWidth={3} aria-hidden />
      </Handle>
    </>
  );
}

function ToolButton({
  onClick,
  icon,
  label,
  tone = "plain",
  disabled,
  title,
}: {
  onClick: () => void;
  icon: ReactNode;
  label: string;
  tone?: "plain" | "green" | "red" | "accent";
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={clsx(
        "nodrag inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold shadow-[0_8px_20px_-8px_rgb(0_0_0/0.6)] transition-transform hover:-translate-y-px disabled:opacity-50",
        tone === "green" && "bg-verdict-green text-white",
        tone === "red" && "bg-verdict-red text-white",
        tone === "accent" && "bg-saffron text-night",
        tone === "plain" && "bg-white text-ink",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function IconTool({ onClick, icon, label, active }: { onClick: () => void; icon: ReactNode; label: string; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={clsx(
        "nodrag grid size-8 place-items-center rounded-full shadow-[0_8px_20px_-8px_rgb(0_0_0/0.6)] transition-transform hover:-translate-y-px",
        active ? "bg-saffron text-night" : "bg-white text-ink",
      )}
    >
      {icon}
    </button>
  );
}

function Toolbar({ id, children }: { id: string; children: ReactNode }) {
  const desk = useDesk();
  const visible = desk.selectedId === id;
  // near an edge of the canvas the toolbar lines up with the card's inner side, so it stays in view
  const [place, setPlace] = useState<{ align: "start" | "center" | "end"; position: Position }>({ align: "center", position: Position.Top });
  useLayoutEffect(() => {
    if (!visible) return;
    const el = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
    const card = el?.getBoundingClientRect();
    const box = el?.closest(".desk-canvas")?.getBoundingClientRect();
    if (!card || !box) return;
    const align = card.left - box.left < 140 ? "start" : box.right - card.right < 140 ? "end" : "center";
    setPlace({ align, position: card.top - box.top < 80 ? Position.Bottom : Position.Top });
  }, [visible, id]);
  return (
    <NodeToolbar isVisible={visible} position={place.position} align={place.align} offset={14} className="flex items-center gap-1.5 rounded-full bg-night/85 p-1 ring-1 ring-white/15 backdrop-blur">
      {children}
    </NodeToolbar>
  );
}

/** The strings at this card: each one can be picked or cut without aiming at the line. */
function StringsTool({ id }: { id: string }) {
  const desk = useDesk();
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState({ x: "left-0", y: "top-full mt-2" });
  const ref = useRef<HTMLDivElement>(null);
  const list = desk.stringsOf(id);
  if (!list.length) return null;
  // open toward the free side of the canvas so the list is never cut off
  const toggle = () => {
    const r = ref.current?.getBoundingClientRect();
    const box = ref.current?.closest(".desk-canvas")?.getBoundingClientRect();
    if (r && box) {
      const height = Math.min(300, list.length * 44 + 16);
      setSide({
        x: box.right - r.left >= 310 ? "left-0" : "right-0",
        y: box.bottom - r.bottom >= height + 12 ? "top-full mt-2" : "bottom-full mb-2",
      });
    }
    setOpen((o) => !o);
  };
  return (
    <div ref={ref} className="relative">
      <IconTool onClick={toggle} icon={<Spline className="size-4" aria-hidden />} label={`Iplar (${list.length})`} active={open} />
      {open && (
        <div
          className={clsx(
            "nodrag nowheel absolute z-10 max-h-[300px] w-[300px] overflow-y-auto rounded-[14px] bg-night/95 p-1.5 text-white shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)] ring-1 ring-white/15",
            side.x,
            side.y,
          )}
        >
          {list.map((s) => (
            <div key={s.id} className="flex items-center gap-2 rounded-[10px] px-2 py-1.5 hover:bg-white/10">
              <i className="w-5 shrink-0" style={{ borderTop: `2px ${s.dashed ? "dashed" : "solid"} ${s.color}` }} aria-hidden />
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left text-[12.5px]"
                title="Ipni tanlaş"
                onClick={() => {
                  setOpen(false);
                  desk.selectEdge(s.id);
                }}
              >
                {s.other}
                {s.label && <span className="text-white/55"> ({s.label})</span>}
              </button>
              {s.cuttable && (
                <button
                  type="button"
                  title="Uziş"
                  aria-label="Uziş"
                  onClick={() => {
                    setOpen(false);
                    desk.cutEdge(s.id);
                  }}
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-verdict-red text-white hover:brightness-110"
                >
                  <Scissors className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Root, link and strings: the same three on every card. */
function CommonTools({ id }: { id: string }) {
  const desk = useDesk();
  return (
    <>
      {desk.rootId !== id && (
        <ToolButton
          onClick={() => desk.makeRoot(id)}
          icon={<Crosshair className="size-3.5" aria-hidden />}
          label="Ildiz"
          title={desk.mode === "tree" ? "Şu kartadan daraxt qiliş" : "Şu kartani markazga qöyiş"}
        />
      )}
      <ToolButton onClick={() => desk.startLink(id)} icon={<Link2 className="size-3.5" aria-hidden />} label="Ulaş" title="Boşqa kartaga ip tortiş" />
      <StringsTool id={id} />
    </>
  );
}

function CollapseBadge({ id }: { id: string }) {
  const desk = useDesk();
  const hidden = desk.hiddenCount[id] ?? 0;
  if (!desk.collapsed.has(id) || !hidden) return null;
  return (
    <button
      type="button"
      onClick={() => desk.toggleCollapse(id)}
      className="nodrag absolute -bottom-3 left-1/2 z-[3] -translate-x-1/2 rounded-full bg-saffron px-2.5 py-0.5 text-[11.5px] font-bold text-night shadow"
    >
      +{hidden}
    </button>
  );
}

/* ------------------------------------------------------------------ chips: small counters on a card */

export type DeskChip = { label: string; tone: "plain" | "red" | "green" };

const CHIP_LIGHT: Record<DeskChip["tone"], string> = {
  plain: "bg-porcelain text-ink-soft",
  red: "bg-carmine-50 text-carmine",
  green: "bg-verdict-green-50 text-verdict-green",
};
const CHIP_DARK: Record<DeskChip["tone"], string> = {
  plain: "bg-white/12",
  red: "bg-[#ff6b5e]/25 text-[#ffc2bc]",
  green: "bg-[#22c55e]/20 text-[#bff0d0]",
};

/* ------------------------------------------------------------------ document: a sheet of paper */

export type DeskDocData = {
  company: string;
  title: string;
  subtitle?: string;
  unfair: number;
  confirmed: number;
  rejected: number;
  /** replaces the "Hujjat" header (a seller, a market) */
  kicker?: string;
  /** replace the three finding counters */
  chips?: DeskChip[];
};

const FOLD = "polygon(0 0, calc(100% - 30px) 0, 100% 30px, 100% 100%, 0 100%)";

export const DeskDoc = memo(function DeskDoc({ id, data, selected }: NodeProps<Node<DeskDocData, "doc">>) {
  const desk = useDesk();
  const isRoot = desk.rootId === id;
  return (
    <div className={clsx("group relative w-[280px]", isRoot && "desk-root")}>
      <Toolbar id={id}>
        <CommonTools id={id} />
        {desk.openNode && <IconTool onClick={() => desk.openNode!(id)} icon={<FileText className="size-4" aria-hidden />} label="Oçiş" />}
      </Toolbar>
      {/* sheets under the top one: this card is a document */}
      <span className="absolute inset-0 translate-x-[10px] translate-y-[9px] rotate-[2.2deg] rounded-[4px] bg-[#c9d4e6]" style={{ clipPath: FOLD }} aria-hidden />
      <span className="absolute inset-0 translate-x-[5px] translate-y-[5px] rotate-[1deg] rounded-[4px] bg-[#e3e9f3]" style={{ clipPath: FOLD }} aria-hidden />
      <div className="card-pin relative" style={{ filter: "drop-shadow(0 22px 26px rgb(0 0 0 / 0.55))" }}>
        <div
          className={clsx("relative min-h-[150px] overflow-hidden rounded-[4px] bg-white text-ink", selected && "ring-[3px] ring-inset ring-saffron")}
          style={{ clipPath: FOLD }}
        >
          <Ports />
          <div className="flex items-center gap-2 bg-turquoise px-4 py-2 pr-10 text-[12px] font-semibold text-white">
            <FileText className="size-3.5" aria-hidden /> {data.kicker ?? data.subtitle ?? "Hujjat"}
          </div>
          <div className="px-4 pb-4 pt-3">
            <p className="text-[16px] font-semibold leading-snug">{data.company}</p>
            <p className="line-clamp-2 font-serif text-[12.5px] leading-snug text-ink-soft">{data.title}</p>
            <div className="mt-3 flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
              {data.chips ? (
                data.chips.map((c) => (
                  <span key={c.label} className={clsx("rounded-full px-2 py-0.5", CHIP_LIGHT[c.tone])}>
                    {c.label}
                  </span>
                ))
              ) : (
                <>
                  <span className="rounded-full bg-carmine-50 px-2 py-0.5 text-carmine">{data.unfair} band</span>
                  <span className="rounded-full bg-verdict-green-50 px-2 py-0.5 text-verdict-green">{data.confirmed} tasdiq</span>
                  <span className="rounded-full bg-verdict-red-50 px-2 py-0.5 text-verdict-red">{data.rejected} rad</span>
                </>
              )}
            </div>
          </div>
          <div className="desk-far-face gap-2 bg-white px-5" aria-hidden>
            <span className="flex items-center gap-2 text-[17px] font-semibold text-turquoise">
              <FileText className="size-5" aria-hidden /> {data.kicker ?? "Hujjat"}
            </span>
            <span className="line-clamp-2 text-[27px] font-bold leading-[1.1]">{data.company}</span>
            {data.chips ? (
              <span className="text-[19px] font-bold text-carmine">{data.chips[0]?.label}</span>
            ) : (
              <span className="flex gap-2 text-[19px] font-bold">
                <span className="text-carmine">{data.unfair} band</span>
                <span className="text-verdict-green">{data.confirmed} ✓</span>
                <span className="text-verdict-red">{data.rejected} ✗</span>
              </span>
            )}
          </div>
        </div>
        <span className="desk-fold" aria-hidden />
      </div>
      <CollapseBadge id={id} />
    </div>
  );
});

/* ------------------------------------------------------------------ company: a round seal */

export type DeskCompanyData = {
  name: string;
  documents: number;
  unfair: number;
  /** replaces "Kompaniya" (a market, a seller) */
  kicker?: string;
  icon?: "building" | "store" | "user";
  /** replace the document and clause counters */
  chips?: DeskChip[];
};

const SEAL_ICONS = { building: Building2, store: Store, user: UserRound };

export const DeskCompany = memo(function DeskCompany({ id, data, selected }: NodeProps<Node<DeskCompanyData, "company">>) {
  const desk = useDesk();
  const Icon = SEAL_ICONS[data.icon ?? "building"];
  return (
    <div className={clsx("group relative", desk.rootId === id && "desk-root")}>
      <Toolbar id={id}>
        <CommonTools id={id} />
      </Toolbar>
      <div className={clsx("desk-seal relative grid size-[280px] place-items-center rounded-full text-center text-white", selected && "desk-seal-selected")}>
        <Ports />
        <div className="relative px-9">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-saffron/15 ring-1 ring-saffron/45">
            <Icon className="size-6 text-saffron" aria-hidden />
          </span>
          <p className="mt-2 text-[12px] font-semibold text-saffron">{data.kicker ?? "Kompaniya"}</p>
          <p className="mt-0.5 line-clamp-2 text-[22px] font-bold leading-tight">{data.name}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5 text-[12px] font-semibold">
            {data.chips ? (
              data.chips.map((c) => (
                <span key={c.label} className={clsx("rounded-full px-2.5 py-0.5", CHIP_DARK[c.tone])}>
                  {c.label}
                </span>
              ))
            ) : (
              <>
                <span className="rounded-full bg-white/12 px-2.5 py-0.5">{data.documents} hujjat</span>
                <span className="rounded-full bg-[#ff6b5e]/25 px-2.5 py-0.5 text-[#ffc2bc]">{data.unfair} band</span>
              </>
            )}
          </div>
        </div>
        <div className="desk-far-face items-center gap-1 bg-[#0f1f4d] px-8 text-center" aria-hidden>
          <Icon className="size-10 text-saffron" aria-hidden />
          <span className="line-clamp-3 text-[34px] font-bold leading-[1.05]">{data.name}</span>
          <span className="text-[22px] font-semibold text-[#ffc2bc]">{data.chips ? data.chips[data.chips.length - 1]?.label : `${data.unfair} band`}</span>
        </div>
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ law (legal source) */

export type DeskLawData = { title: string; subtitle?: string; count: number; clean?: boolean; articles?: string; countLabel?: string };

export const DeskLaw = memo(function DeskLaw({ id, data, selected }: NodeProps<Node<DeskLawData, "law">>) {
  const desk = useDesk();
  const unit = data.countLabel ?? "band";
  const collapsed = desk.collapsed.has(id);
  return (
    <div className={clsx("group relative w-[240px]", desk.rootId === id && "desk-root")}>
      <Toolbar id={id}>
        <CommonTools id={id} />
        {data.count > 0 && (
          <IconTool
            onClick={() => desk.toggleCollapse(id)}
            icon={collapsed ? <ChevronsUpDown className="size-4" aria-hidden /> : <ChevronsDownUp className="size-4" aria-hidden />}
            label={collapsed ? "Yoyiş" : "Yiğiş"}
          />
        )}
        {desk.openNode && <IconTool onClick={() => desk.openNode!(id)} icon={<Library className="size-4" aria-hidden />} label="Moddalar" />}
      </Toolbar>
      <div
        className={clsx(
          "card-pin relative min-h-[92px] rounded-[12px] p-3.5 ring-1 transition-[box-shadow,opacity] duration-300",
          data.clean ? "bg-white/[0.07] text-white/70 ring-white/15" : "bg-[#13245a] text-white ring-[#ff6b5e]/40",
          selected
            ? "shadow-[0_0_0_3px_rgb(255_216_107/0.9),0_24px_50px_-18px_rgb(0_0_0/0.7)]"
            : data.clean
              ? ""
              : "shadow-[0_0_44px_-8px_rgb(255_107_94/0.5)]",
        )}
        style={{ transform: `rotate(${desk.mode === "tree" ? 0 : tilt(id)}deg)` }}
      >
        <Ports />
        <div className={clsx("desk-far-face gap-1.5 px-4", data.clean ? "bg-[#17213f]" : "bg-[#13245a]")} aria-hidden>
          <span className="line-clamp-2 text-[21px] font-bold leading-[1.12]">{data.title}</span>
          <span className={clsx("text-[19px] font-semibold", data.count ? "text-[#ffb3ac]" : "text-white/55")}>{data.count ? `${data.count} ${unit}` : "toza"}</span>
        </div>
        <div className="flex items-center gap-2 text-[11.5px] text-white/60">
          <Scale className="size-3.5 text-saffron" aria-hidden /> Qonun
          <span className={clsx("ml-auto rounded-full px-2 font-semibold", data.count ? "bg-[#ff6b5e]/20 text-[#ffb3ac]" : "bg-white/10 text-white/60")}>
            {data.count ? `${data.count} ${unit}` : "toza"}
          </span>
        </div>
        <p className="mt-1.5 text-[13.5px] font-semibold leading-snug">{data.title}</p>
        {data.articles && <p className="mt-1 text-[11.5px] text-white/60">{data.articles}</p>}
      </div>
      <CollapseBadge id={id} />
    </div>
  );
});

/* ------------------------------------------------------------------ clause */

export type DeskClauseData = {
  number: string | null;
  excerpt: string;
  severity: Severity | null;
  category: string;
  decision: Decision;
  dim?: boolean;
  /** replaces the "N-band" label (a signal's period) */
  kicker?: string;
  /** show the excerpt as plain prose, not as a quotation */
  plain?: boolean;
};

export const DeskClause = memo(function DeskClause({ id, data, selected }: NodeProps<Node<DeskClauseData, "clause">>) {
  const desk = useDesk();
  const tone = data.severity ? SEVERITY_TONE[data.severity] : null;
  const busy = desk.busy.has(id);
  const verdict =
    data.decision === "confirmed"
      ? "border-verdict-green bg-verdict-green-50"
      : data.decision === "rejected"
        ? "border-verdict-red bg-verdict-red-50"
        : "border-transparent bg-[#fffdf6]";
  return (
    <div className={clsx("group relative w-[260px]", desk.rootId === id && "desk-root")}>
      <Toolbar id={id}>
        {data.decision !== "confirmed" && desk.decide && (
          <ToolButton tone="green" disabled={busy} onClick={() => desk.decide!(id, "confirmed")} icon={<Check className="size-3.5" aria-hidden />} label="Tasdiqlaş" />
        )}
        {data.decision !== "rejected" && desk.decide && (
          <ToolButton tone="red" disabled={busy} onClick={() => desk.decide!(id, "rejected")} icon={<X className="size-3.5" aria-hidden />} label="Rad etiş" />
        )}
        {data.decision !== "pending" && desk.decide && (
          <ToolButton disabled={busy} onClick={() => desk.decide!(id, "pending")} icon={<RotateCcw className="size-3.5" aria-hidden />} label="Bekor qiliş" />
        )}
        <CommonTools id={id} />
        {desk.openNode && <IconTool onClick={() => desk.openNode!(id)} icon={<FileText className="size-4" aria-hidden />} label="Matn" />}
      </Toolbar>
      <div
        className={clsx(
          "card-pin relative overflow-hidden rounded-[12px] border-2 text-ink transition-[box-shadow,background,border-color,opacity] duration-300",
          verdict,
          selected
            ? "shadow-[0_0_0_3px_rgb(255_216_107/0.9),0_24px_50px_-18px_rgb(0_0_0/0.7)]"
            : data.decision === "confirmed"
              ? "shadow-[0_0_0_1px_rgb(22_163_74/0.4),0_0_30px_-6px_rgb(34_197_94/0.75),0_18px_40px_-18px_rgb(0_0_0/0.65)]"
              : data.decision === "rejected"
                ? "shadow-[0_0_0_1px_rgb(220_38_38/0.35),0_0_30px_-6px_rgb(239_68_68/0.65),0_18px_40px_-18px_rgb(0_0_0/0.65)]"
                : "shadow-[0_18px_40px_-18px_rgb(0_0_0/0.65)]",
          busy && "animate-pulse",
        )}
        style={{ transform: `rotate(${desk.mode === "tree" ? 0 : tilt(id)}deg)` }}
      >
        <Ports />
        <div
          className={clsx(
            "desk-far-face left-1.5 gap-1 pl-4 pr-3",
            data.decision === "confirmed" ? "bg-[#d5f3e0]" : data.decision === "rejected" ? "bg-[#fcdede]" : "bg-[#fffdf6]",
          )}
          aria-hidden
        >
          <span
            className={clsx(
              "flex items-baseline justify-between text-[40px] font-bold leading-none",
              data.decision === "confirmed" ? "text-verdict-green" : data.decision === "rejected" ? "text-verdict-red" : (tone?.text ?? "text-ink"),
            )}
          >
            {/* the corner badge carries the ✓ or ✗; no second mark here */}
            {data.kicker ?? data.number ?? "Band"}
          </span>
          <span className="line-clamp-2 text-[21px] font-semibold leading-[1.12]">{data.category}</span>
        </div>
        <span
          className={clsx(
            "absolute inset-y-0 left-0 w-1.5",
            data.decision === "confirmed" ? "bg-verdict-green" : data.decision === "rejected" ? "bg-verdict-red" : (tone?.bar ?? "bg-rule-strong"),
          )}
          aria-hidden
        />
        <div className="p-3 pl-4">
          <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold">
            <span className="text-ink-faint">{data.kicker ?? (data.number ? `${data.number}-band` : "Band")}</span>
            {data.decision === "pending" && data.severity && <span className={tone?.text}>{SEVERITY_LABEL[data.severity]}</span>}
            {data.decision === "confirmed" && <span className="rounded-full bg-verdict-green px-2 py-px text-[10.5px] text-white">Tasdiqlandi</span>}
            {data.decision === "rejected" && <span className="rounded-full bg-verdict-red px-2 py-px text-[10.5px] text-white">Rad etildi</span>}
          </div>
          <p className="mt-1 text-[13px] font-semibold leading-snug">{data.category}</p>
          <p className="mt-1 line-clamp-3 font-serif text-[12px] leading-snug text-ink-soft">{data.plain ? data.excerpt : `«${data.excerpt}»`}</p>
        </div>
      </div>
      {data.decision !== "pending" && (
        <span
          className={clsx(
            "desk-verdict-badge pointer-events-none absolute -right-2 -top-2 z-[4] grid size-7 place-items-center rounded-full text-white shadow-[0_6px_14px_-4px_rgb(0_0_0/0.6)] ring-[3px] ring-[#0b1636]",
            data.decision === "confirmed" ? "bg-verdict-green" : "bg-verdict-red",
          )}
          aria-hidden
        >
          {data.decision === "confirmed" ? <Check className="size-4" strokeWidth={3.2} /> : <X className="size-4" strokeWidth={3.2} />}
        </span>
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ inspector note */

export type DeskNoteData = { text: string };

export const DeskNote = memo(function DeskNote({ id, data, selected }: NodeProps<Node<DeskNoteData, "note">>) {
  const desk = useDesk();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(data.text);
  return (
    <div className="group relative w-[210px]">
      <Toolbar id={id}>
        <ToolButton onClick={() => setEditing(true)} icon={<StickyNote className="size-3.5" aria-hidden />} label="Tahrirlaş" />
        <ToolButton onClick={() => desk.startLink(id)} icon={<Link2 className="size-3.5" aria-hidden />} label="Ulaş" title="Boşqa kartaga ip tortiş" />
        <StringsTool id={id} />
        <ToolButton tone="red" onClick={() => desk.removeNote(id)} icon={<Trash2 className="size-3.5" aria-hidden />} label="Öçiriş" />
      </Toolbar>
      <div
        className={clsx(
          "relative min-h-[96px] rounded-[4px] bg-[#ffe58f] p-3 pt-4 text-[13px] leading-snug text-[#3a2f0b]",
          selected ? "shadow-[0_0_0_3px_rgb(255_255_255/0.9),0_20px_40px_-16px_rgb(0_0_0/0.7)]" : "shadow-[0_20px_40px_-18px_rgb(0_0_0/0.7)]",
        )}
        style={{ transform: `rotate(${tilt(id) * 2}deg)` }}
        onDoubleClick={() => setEditing(true)}
      >
        <span className="absolute -top-2 left-1/2 h-4 w-14 -translate-x-1/2 rotate-[-3deg] bg-white/50" aria-hidden />
        <Ports />
        {!editing && (
          <div className="desk-far-face bg-[#ffe58f] px-3" aria-hidden>
            <span className="line-clamp-3 text-[22px] font-semibold leading-[1.12]">{data.text}</span>
          </div>
        )}
        {editing ? (
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              setEditing(false);
              desk.updateNote(id, text.trim() || "Izoh");
            }}
            className="nodrag nowheel h-24 w-full resize-none bg-transparent font-medium outline-none"
          />
        ) : (
          <p className="whitespace-pre-line font-medium">{data.text}</p>
        )}
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ orbit rings (background) */

export type DeskRingsData = { radii: number[]; labels: string[] };

export const DeskRings = memo(function DeskRings({ data }: NodeProps<Node<DeskRingsData, "rings">>) {
  if (!data.radii.length) return null;
  const max = Math.max(...data.radii) + 60;
  return (
    <svg width={max * 2} height={max * 2} className="pointer-events-none overflow-visible" aria-hidden>
      <defs>
        <radialGradient id="desk-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2a52b0" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#2a52b0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={max} cy={max} r={data.radii[0] * 0.8} fill="url(#desk-core)" />
      {data.radii.map((r, i) => (
        <g key={r}>
          <circle cx={max} cy={max} r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2" strokeDasharray={i % 2 ? "2 12" : "10 12"} />
          <text x={max + 14} y={max - r - 14} fill="rgba(255,255,255,0.55)" fontSize="26" fontWeight="600" fontFamily="var(--font-sans)">
            {data.labels[i]}
          </text>
        </g>
      ))}
    </svg>
  );
});

export const deskNodeTypes = {
  doc: DeskDoc,
  company: DeskCompany,
  law: DeskLaw,
  clause: DeskClause,
  note: DeskNote,
  rings: DeskRings,
};

/** Approximate card sizes, to centre cards on their layout point before they are measured. */
export const NODE_SIZE: Record<string, { w: number; h: number }> = {
  doc: { w: 280, h: 150 },
  company: { w: 280, h: 280 },
  law: { w: 240, h: 96 },
  clause: { w: 260, h: 118 },
  note: { w: 210, h: 96 },
};
