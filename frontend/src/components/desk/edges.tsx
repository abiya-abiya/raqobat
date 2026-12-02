/* Desk strings: centre to centre with a slight sag. A selected cuttable string shows scissors. */
import { BaseEdge, EdgeLabelRenderer, useInternalNode } from "@xyflow/react";
import type { Edge, EdgeProps } from "@xyflow/react";
import clsx from "clsx";
import { Scissors } from "lucide-react";
import { memo } from "react";
import { useDesk } from "./context";
import { scissorsOffset, stringGeometry } from "./geometry";

export type DeskTone = "support" | "high" | "medium" | "low" | "confirmed" | "rejected" | "note";

export const COLOR: Record<DeskTone, string> = {
  support: "rgba(255,255,255,0.32)",
  high: "#ff6b5e",
  medium: "#f5a623",
  low: "#7da2f0",
  confirmed: "#22c55e",
  rejected: "#ef4444",
  note: "#ffd86b",
};

export type DeskEdgeData = {
  tone: DeskTone;
  label?: string;
  cuttable?: boolean;
  dashed?: boolean;
  active?: boolean;
  dim?: boolean;
  /** a clause's second or later law: drawn quietly until its clause or law is in focus */
  faint?: boolean;
  /** "elbow": a tree branch from the parent's bottom to the child's top; otherwise a sagging string */
  shape?: "curve" | "elbow" | "elbow-right";
};

export const DeskEdge = memo(function DeskEdge({ id, source, target, data, selected }: EdgeProps<Edge<DeskEdgeData, "desk">>) {
  const desk = useDesk();
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  if (!s || !t) return null;
  const box = (n: NonNullable<typeof s>) => ({
    x: n.internals.positionAbsolute.x + (n.measured.width ?? 0) / 2,
    y: n.internals.positionAbsolute.y + (n.measured.height ?? 0) / 2,
    w: n.measured.width ?? 0,
    h: n.measured.height ?? 0,
  });
  const g = stringGeometry(box(s), box(t), data?.shape ?? "curve");
  const path = g.path;
  const { x: lx, y: ly } = g.label;
  const scissorsTransform = () => {
    const at = desk.cutAt?.edgeId === id ? desk.cutAt : null;
    const clicked = at?.x !== undefined && at?.y !== undefined;
    const anchor = clicked ? g.nearest({ x: at!.x!, y: at!.y! }) : g.nearest(g.label);
    // anchored at the label, the button also clears the label pill
    const pill = !clicked && data?.label ? { w: data.label.length * 6.6 + 18, h: 22 } : undefined;
    const off = scissorsOffset(anchor, anchor, at ? { x: at.cx, y: at.cy } : { x: anchor.x, y: anchor.y - 1 }, { w: 92, h: 40 }, pill);
    return `translate(-50%, -50%) translate(${anchor.x}px, ${anchor.y}px) scale(calc(1 / var(--desk-zoom, 1))) translate(${off.dx}px, ${off.dy}px)`;
  };
  const tone = data?.tone ?? "support";
  const strong = tone !== "support";
  const active = selected || data?.active;
  const color = COLOR[tone];
  return (
    <>
      {strong && (
        <path
          d={path}
          fill="none"
          stroke={color}
          strokeOpacity={data?.dim ? 0.05 : active ? 0.5 : tone === "confirmed" || tone === "rejected" ? 0.34 : 0.2}
          strokeWidth={active ? 12 : 8}
          className="desk-string-glow"
          style={{ filter: "blur(4px)" }}
        />
      )}
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={26}
        className={clsx("desk-string", active && strong && !data?.dashed && "string-flow")}
        style={{
          stroke: color,
          strokeWidth: strong ? (active ? 3.2 : tone === "confirmed" || tone === "rejected" ? 2.8 : 2.2) : 1.4,
          strokeDasharray: data?.dashed ? "7 7" : undefined,
          opacity: data?.dim ? 0.18 : data?.faint && !active ? 0.38 : 1,
          transition: "opacity .3s, stroke .3s",
        }}
      />
      {data?.label && (
        <EdgeLabelRenderer>
          <div
            className="desk-edge-label nodrag nopan absolute items-center gap-1"
            data-active={active ? "true" : undefined}
            style={{
              // a string in focus keeps its label readable at any zoom
              transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)${active ? " scale(calc(1 / min(var(--desk-zoom, 1), 1)))" : ""}`,
              pointerEvents: "all",
              opacity: data?.dim ? 0.25 : data?.faint && !active ? 0.5 : 1,
              // a selected string is lifted to z 1000 by React Flow; its label stays above it
              zIndex: active ? 1100 : undefined,
            }}
          >
            <span
              onClick={() => desk.selectEdge(id)}
              title="Ipni tanlaş"
              className={clsx(
                "cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6)]",
                active ? "bg-saffron text-night" : "bg-night/90 text-white/85 ring-1 ring-white/15",
              )}
            >
              {data.label}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
      {selected && data?.cuttable && (
        <EdgeLabelRenderer>
          {/* scissors open beside the point where the string was picked, toward free space,
              above every string and card, at a steady screen size */}
          <button
            type="button"
            onClick={() => desk.cutEdge(id)}
            title="Uziş (Delete)"
            className="desk-cut nodrag nopan absolute inline-flex h-9 items-center gap-1.5 rounded-full bg-verdict-red px-3.5 text-[12.5px] font-semibold text-white shadow-[0_10px_24px_-8px_rgb(0_0_0/0.75)] ring-2 ring-white hover:brightness-110"
            style={{ transform: scissorsTransform(), pointerEvents: "all", zIndex: 1200 }}
          >
            <Scissors className="size-4" aria-hidden /> Uziş
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

export const deskEdgeTypes = { desk: DeskEdge };
