/* A red string between two cards, centre to centre with a slight sag, its label pinned at the middle.
   A selected string offers "Uziş" (also the Delete key). The label moves along the string when another
   card sits on its middle, so it never covers a card's text. */
import { BaseEdge, EdgeLabelRenderer, useInternalNode, useNodesStore } from "@xyflow/react";
import type { Edge, EdgeProps } from "@xyflow/react";
import clsx from "clsx";
import { Scissors } from "lucide-react";
import { memo } from "react";
import { placeLabel, stringGeometry } from "../desk/geometry";
import { arrowHead, headPoints } from "./arrow";

export type StringData = { label: string; active: boolean; dim: boolean; onCut: (id: string) => void; directed?: boolean };

const RED = "#ff6b5e";

export const StringEdge = memo(function StringEdge({ id, source, target, data, selected }: EdgeProps<Edge<StringData, "string">>) {
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  useNodesStore((st) => st.nodes); // re-place the label when any card moves
  const lookup = useNodesStore((st) => st.nodeLookup);
  if (!s || !t || !data) return null;
  const box = (n: NonNullable<typeof s>) => ({
    x: n.internals.positionAbsolute.x + (n.measured.width ?? 0) / 2,
    y: n.internals.positionAbsolute.y + (n.measured.height ?? 0) / 2,
    w: n.measured.width ?? 0,
    h: n.measured.height ?? 0,
  });
  const g = stringGeometry(box(s), box(t), "curve", { trim: true });
  const others = [...lookup.values()].filter((n) => n.id !== source && n.id !== target && n.measured.width).map(box);
  const spot = data.label ? placeLabel(g, others, { w: data.label.length * 6.5 + 18, h: 22 }) : g.label;
  const lit = selected || data.active;
  // a directed string ("A ergaşadi B") ends in an arrowhead on its target card
  const head = data.directed && g.at ? arrowHead(g.at(1), g.at(0.96), lit ? 15 : 13) : null;
  return (
    <>
      <path d={g.path} fill="none" stroke={RED} strokeOpacity={data.dim ? 0.04 : lit ? 0.5 : 0.18} strokeWidth={lit ? 12 : 8} style={{ filter: "blur(4px)" }} />
      <BaseEdge
        id={id}
        path={g.path}
        interactionWidth={24}
        style={{ stroke: RED, strokeWidth: lit ? 3 : 2.2, opacity: data.dim ? 0.15 : 1, transition: "opacity .3s" }}
      />
      {head && <polygon points={headPoints(head)} fill={RED} opacity={data.dim ? 0.15 : 1} />}
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan absolute flex items-center gap-1.5"
          style={{
            transform: `translate(-50%, -50%) translate(${spot.x}px, ${spot.y}px)`,
            pointerEvents: "all",
            opacity: data.dim ? 0.2 : 1,
            zIndex: selected ? 1100 : undefined,
          }}
        >
          {data.label && (
            <span
              className={clsx(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6)]",
                lit ? "bg-saffron text-night" : "bg-night/90 text-white/85 ring-1 ring-white/15",
              )}
            >
              {data.label}
            </span>
          )}
          {selected && (
            <button
              type="button"
              onClick={() => data.onCut(id)}
              title="Ipni uziş (Delete)"
              className="inline-flex h-7 items-center gap-1 rounded-full bg-verdict-red px-2.5 text-[12px] font-semibold text-white ring-2 ring-white hover:brightness-110"
            >
              <Scissors className="size-3.5" aria-hidden /> Uziş
            </button>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
});

export const stringTypes = { string: StringEdge };
