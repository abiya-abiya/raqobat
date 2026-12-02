/* Investigation-board cards for React Flow. Handles are invisible: edges are drawn as strings. */
import { Handle, Position } from "@xyflow/react";
import type { Node, NodeProps } from "@xyflow/react";
import clsx from "clsx";
import { BookMarked, FileText, Globe, Library, Scale, Type, Upload } from "lucide-react";
import { memo } from "react";
import { SEVERITY_LABEL, SEVERITY_TONE } from "../../lib/labels";
import type { Decision, RunStatus, Severity, SourceKind } from "../../lib/types";
import { tilt } from "./layout";

const hidden = "!h-2 !w-2 !min-h-0 !min-w-0 !border-0 !bg-transparent";

function Ports() {
  return (
    <>
      <Handle type="target" position={Position.Left} className={hidden} isConnectable={false} />
      <Handle type="source" position={Position.Right} className={hidden} isConnectable={false} />
    </>
  );
}

function Card({ id, children, className, selected }: { id: string; children: React.ReactNode; className?: string; selected?: boolean }) {
  return (
    <div
      className={clsx(
        "card-pin relative rounded-[10px] transition-[box-shadow,transform] duration-200",
        selected ? "shadow-[0_0_0_3px_rgb(255_216_107/0.9),0_24px_50px_-18px_rgb(0_0_0/0.7)]" : "shadow-[0_18px_40px_-18px_rgb(0_0_0/0.65)]",
        className,
      )}
      style={{ transform: `rotate(${tilt(id)}deg)` }}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ document */

export type DocNodeData = {
  company: string;
  title: string;
  subtitle?: string;
  unfair?: number;
  high?: number;
  synthetic?: boolean;
  status?: RunStatus;
};

export const DocNode = memo(function DocNode({ id, data, selected }: NodeProps<Node<DocNodeData, "doc">>) {
  return (
    <Card id={id} selected={selected} className="w-[250px] bg-sheet p-4 text-ink">
      <Ports />
      <div className="flex items-center gap-2 text-[12px] font-medium text-ink-faint">
        <FileText className="size-3.5" aria-hidden /> {data.subtitle ?? "Hujjat"}
        {data.synthetic && <span className="rounded-full bg-amber-50 px-1.5 text-amber">sintetik</span>}
      </div>
      <p className="mt-1.5 text-[15px] font-semibold leading-snug">{data.company}</p>
      <p className="text-[13px] leading-snug text-ink-soft">{data.title}</p>
      {data.unfair !== undefined && (
        <div className="mt-3 flex items-center gap-2 text-[12.5px]">
          <span className={clsx("rounded-full px-2 py-0.5 font-semibold", data.unfair ? "bg-carmine-50 text-carmine" : "bg-turquoise-50 text-turquoise")}>
            {data.unfair} adolatsiz
          </span>
          {!!data.high && <span className="text-carmine">{data.high} yuqori</span>}
        </div>
      )}
    </Card>
  );
});

/* ------------------------------------------------------------------ clause */

export type ClauseNodeData = {
  number: string | null;
  excerpt: string;
  severity: Severity | null;
  category: string;
  decision: Decision;
};

export const ClauseNode = memo(function ClauseNode({ id, data, selected }: NodeProps<Node<ClauseNodeData, "clause">>) {
  const tone = data.severity ? SEVERITY_TONE[data.severity] : null;
  return (
    <Card id={id} selected={selected} className="w-[270px] cursor-pointer overflow-hidden bg-[#fffdf6] text-ink">
      <Ports />
      <span className={clsx("absolute inset-y-0 left-0 w-1.5", tone?.bar ?? "bg-rule-strong")} aria-hidden />
      <div className="p-3.5 pl-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-semibold text-ink-faint">{data.number ? `${data.number}-band` : "Band"}</span>
          {data.severity && <span className={clsx("text-[11.5px] font-semibold", tone?.text)}>{SEVERITY_LABEL[data.severity]}</span>}
        </div>
        <p className="mt-1 text-[13px] font-semibold leading-snug">{data.category}</p>
        <p className="mt-1.5 line-clamp-3 font-serif text-[12.5px] leading-snug text-ink-soft">«{data.excerpt}»</p>
        {data.decision !== "pending" && (
          <span
            className={clsx(
              "absolute -right-1 bottom-2 rotate-[-8deg] rounded-[5px] border-2 px-1.5 text-[11px] font-bold",
              data.decision === "confirmed" ? "border-turquoise text-turquoise" : "border-slate text-slate",
            )}
          >
            {data.decision === "confirmed" ? "Tasdiqlandi" : "Rad etildi"}
          </span>
        )}
      </div>
    </Card>
  );
});

/* ------------------------------------------------------------------ law article */

export type LawNodeData = { label: string; title: string; count?: number };

export const LawNode = memo(function LawNode({ id, data, selected }: NodeProps<Node<LawNodeData, "law">>) {
  return (
    <Card id={id} selected={selected} className="w-[250px] cursor-pointer bg-[#13245a] p-4 text-white ring-1 ring-white/15">
      <Ports />
      <div className="flex items-center gap-2 text-[12px] text-white/60">
        <Scale className="size-3.5 text-saffron" aria-hidden /> Qonun moddasi
        {!!data.count && <span className="ml-auto rounded-full bg-white/10 px-2 text-white/80">{data.count} ta band</span>}
      </div>
      <p className="mt-1.5 text-[13.5px] font-semibold leading-snug">{data.label}</p>
      <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-white/70">{data.title}</p>
    </Card>
  );
});

/* ------------------------------------------------------------------ collection hub */

export type HubNodeData = { name: string; nSources?: number; nArticles?: number; nDocuments?: number; caption?: string[] };

export const HubNode = memo(function HubNode({ data, selected }: NodeProps<Node<HubNodeData, "hub">>) {
  return (
    <div
      className={clsx(
        "grad-tile grid size-[190px] place-items-center rounded-full p-5 text-center text-white ring-8 ring-white/10",
        selected ? "shadow-[0_0_0_4px_rgb(255_216_107/0.9),0_0_80px_10px_rgb(42_82_176/0.6)]" : "shadow-[0_0_80px_6px_rgb(42_82_176/0.55)]",
      )}
    >
      <Ports />
      <div>
        <Library className="mx-auto size-6 text-saffron" aria-hidden />
        <p className="mt-1.5 text-[15px] font-semibold leading-tight">{data.name}</p>
        {(data.caption ?? [`${data.nSources ?? 0} manba, ${data.nArticles ?? 0} modda`, `${data.nDocuments ?? 0} hujjat`]).map((line) => (
          <p key={line} className="mt-0.5 text-[11.5px] text-white/75">
            {line}
          </p>
        ))}
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ legal source */

export const KIND_LABEL: Record<SourceKind, string> = {
  builtin: "Asosiy qonun",
  lexuz: "lex.uz",
  url: "Havola",
  file: "Fayl",
  text: "Matn",
};
const KIND_ICON: Record<SourceKind, typeof Globe> = { builtin: BookMarked, lexuz: Globe, url: Globe, file: Upload, text: Type };

export type SourceNodeData = { title: string; kind: SourceKind; nArticles: number; code: string };

export const SourceNode = memo(function SourceNode({ id, data, selected }: NodeProps<Node<SourceNodeData, "source">>) {
  const Icon = KIND_ICON[data.kind];
  return (
    <Card id={id} selected={selected} className="w-[230px] cursor-pointer bg-sheet p-3.5 text-ink">
      <Ports />
      <div className="flex items-center gap-2 text-[11.5px] font-medium text-cobalt">
        <Icon className="size-3.5" aria-hidden /> {KIND_LABEL[data.kind]}
        <span className="ml-auto text-ink-faint">{data.nArticles} modda</span>
      </div>
      <p className="mt-1.5 line-clamp-2 text-[13.5px] font-semibold leading-snug">{data.title}</p>
    </Card>
  );
});

/* ------------------------------------------------------------------ edition */

export type EditionNodeData = { date: string; effective: string | null; findings: number; first: boolean; active?: boolean };

export const EditionNode = memo(function EditionNode({ id, data, selected }: NodeProps<Node<EditionNodeData, "edition">>) {
  return (
    <Card id={id} selected={selected || data.active} className="w-[200px] cursor-pointer bg-sheet p-3.5 text-ink">
      <Ports />
      <p className="text-[11.5px] font-medium text-ink-faint">{data.first ? "Birinçi tahrir" : "Yangi tahrir"}</p>
      <p className="mt-0.5 text-[17px] font-semibold">{data.date}</p>
      <p className="text-[12px] text-ink-soft">{data.effective ? `kuçga kiriş ${data.effective}` : "kuçga kiriş sanasi yöq"}</p>
      <p className="mt-2 text-[12px] font-semibold text-carmine">{data.findings} adolatsiz band</p>
    </Card>
  );
});

/* ------------------------------------------------------------------ summary bubble */

export type NoteNodeData = { text: string };

export const NoteNode = memo(function NoteNode({ data }: NodeProps<Node<NoteNodeData, "note">>) {
  return (
    <div className="rounded-full border border-dashed border-white/30 bg-white/5 px-4 py-2 text-[12.5px] text-white/70">
      <Ports />
      {data.text}
    </div>
  );
});

export const nodeTypes = {
  doc: DocNode,
  clause: ClauseNode,
  law: LawNode,
  hub: HubNode,
  source: SourceNode,
  edition: EditionNode,
  note: NoteNode,
};
