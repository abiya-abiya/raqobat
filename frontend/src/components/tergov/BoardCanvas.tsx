/* The investigation board: cards where the inspector put them, red strings with a short reason,
   sticky notes. Selecting a card fades everything not tied to it (focus, not a filter). */
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  ReactFlow,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import type { Connection, Edge, Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import clsx from "clsx";
import { Maximize, Minimize, Scan, StickyNote, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import type { Board, EntityKind } from "../../lib/types";
import { CanvasBackdrop } from "../flow/CanvasBackdrop";
import { addString, moveNode, removeNode, removeNote, removeString, updateNote } from "./board";
import { cardTypes } from "./cards";
import type { CustomNodeData, EntityNodeData, NoteNodeData } from "./cards";
import { DND_TYPE, DROP_ZONE, readDrop, TOUCH_DROP } from "./dnd";
import type { TouchDropDetail } from "./dnd";
import type { DropPayload } from "./dnd";
import { BoardContext } from "./context";
import type { BoardActions } from "./context";
import { fitAll } from "./fit";
import { isTyping } from "./keys";
import { stringTypes } from "./StringEdge";
import type { StringData } from "./StringEdge";

export const STRING_PRESETS = ["bir manzil", "bir guruh", "narxni birga kötardi", "bir ombor"];

type Pending = { a: string; b: string; x: number; y: number };

export function BoardCanvas({
  board,
  selected,
  onSelect,
  onChange,
  onAddNote,
  onDropItem,
  maximized,
  onToggleMax,
  wrapRef,
}: {
  board: Board;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange: (next: Board) => void;
  onAddNote: () => void;
  /** something dragged in from the left pane, dropped at a board position (top-left of the card) */
  onDropItem: (payload: DropPayload, at: { x: number; y: number }) => void;
  maximized: boolean;
  onToggleMax: () => void;
  wrapRef: RefObject<HTMLDivElement | null>;
}) {
  const flow = useReactFlow();
  const [edgeSel, setEdgeSel] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [dropping, setDropping] = useState(false);
  const boardRef = useRef(board);
  boardRef.current = board;

  const focus = useMemo(() => {
    if (!selected || !board.nodes.some((n) => n.id === selected) || board.nodes.length < 3) return null;
    const ids = new Set([selected]);
    for (const s of board.strings) {
      if (s.a === selected) ids.add(s.b);
      if (s.b === selected) ids.add(s.a);
    }
    return ids;
  }, [selected, board]);

  const derived = useMemo<Node[]>(
    () => [
      ...board.nodes.map((n): Node<EntityNodeData, "entity"> | Node<CustomNodeData, "custom"> =>
        n.kind === "custom"
          ? {
              id: n.id,
              type: "custom",
              position: { x: n.x, y: n.y },
              data: { title: n.title ?? "", text: n.text ?? "", ctype: n.ctype ?? "fact", pinned: n.pinned },
              draggable: !n.pinned,
              selected: n.id === selected,
            }
          : {
              id: n.id,
              type: "entity",
              position: { x: n.x, y: n.y },
              data: { kind: n.kind as EntityKind, ref: n.ref, pinned: n.pinned },
              draggable: !n.pinned,
              selected: n.id === selected,
            },
      ),
      ...board.notes.map(
        (n): Node<NoteNodeData, "note"> => ({
          id: n.id,
          type: "note",
          position: { x: n.x, y: n.y },
          data: { text: n.text },
          selected: n.id === selected,
          connectable: false,
        }),
      ),
    ],
    [board, selected],
  );
  // local copy so a drag moves smoothly; the board takes the position when the drag ends
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(derived);
  useEffect(() => setNodes(derived), [derived, setNodes]);

  const cut = useCallback(
    (id: string) => {
      onChange(removeString(boardRef.current, id));
      setEdgeSel(null);
    },
    [onChange],
  );

  const edges = useMemo<Edge<StringData, "string">[]>(
    () =>
      board.strings.map((s) => ({
        id: s.id,
        source: s.a,
        target: s.b,
        type: "string",
        selected: s.id === edgeSel,
        data: {
          label: s.label,
          directed: s.directed,
          active: selected !== null && (s.a === selected || s.b === selected),
          dim: focus !== null && !(s.a === selected || s.b === selected),
          onCut: cut,
        },
      })),
    [board.strings, edgeSel, selected, focus, cut],
  );

  const actions = useMemo<BoardActions>(
    () => ({
      updateNote: (id, text) => onChange(updateNote(boardRef.current, id, { text })),
      removeNote: (id) => {
        onChange(removeNote(boardRef.current, id));
        onSelect(null);
      },
      focus,
    }),
    [onChange, onSelect, focus],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || c.source === c.target) return;
      const a = flow.getInternalNode(c.source);
      const b = flow.getInternalNode(c.target);
      const rect = wrapRef.current?.getBoundingClientRect();
      if (!a || !b || !rect) return;
      const mid = {
        x: (a.internals.positionAbsolute.x + b.internals.positionAbsolute.x) / 2 + 120,
        y: (a.internals.positionAbsolute.y + b.internals.positionAbsolute.y) / 2 + 40,
      };
      const p = flow.flowToScreenPosition(mid);
      setPending({ a: c.source, b: c.target, x: p.x - rect.left, y: p.y - rect.top });
    },
    [flow, wrapRef],
  );

  // Delete removes the selected string, card or note, unless the inspector is typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "Delete" && e.key !== "Backspace") || isTyping(e.target)) return;
      const b = boardRef.current;
      if (edgeSel) cut(edgeSel);
      else if (selected && b.nodes.some((n) => n.id === selected)) {
        onChange(removeNode(b, selected));
        onSelect(null);
      } else if (selected && b.notes.some((n) => n.id === selected)) {
        onChange(removeNote(b, selected));
        onSelect(null);
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [edgeSel, selected, cut, onChange, onSelect]);

  // a finger drag from the left pane (see dnd.ts)
  const dropRef = useRef(onDropItem);
  dropRef.current = onDropItem;
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const on = (e: Event) => {
      const { payload, x, y } = (e as CustomEvent<TouchDropDetail>).detail;
      const p = flow.screenToFlowPosition({ x, y });
      dropRef.current(payload, { x: p.x - 120, y: p.y - 40 });
    };
    el.addEventListener(TOUCH_DROP, on);
    return () => el.removeEventListener(TOUCH_DROP, on);
  }, [flow, wrapRef]);

  return (
    <BoardContext.Provider value={actions}>
      <div
        ref={wrapRef}
        {...{ [DROP_ZONE]: "" }}
        className={clsx("desk-canvas relative h-full w-full overflow-hidden", dropping && "outline outline-[3px] -outline-offset-[3px] outline-saffron")}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(DND_TYPE)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDropping(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) setDropping(false);
        }}
        onDrop={(e) => {
          setDropping(false);
          const payload = readDrop(e);
          if (!payload) return;
          e.preventDefault();
          const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          onDropItem(payload, { x: p.x - 120, y: p.y - 40 });
        }}
      >
        <CanvasBackdrop />
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={cardTypes}
          edgeTypes={stringTypes}
          onNodesChange={onNodesChange}
          onNodeClick={(_, n) => {
            setEdgeSel(null);
            onSelect(n.id);
          }}
          onNodeDragStart={(_, n) => {
            setEdgeSel(null);
            onSelect(n.id);
          }}
          onNodeDragStop={(_, n) => {
            const b = boardRef.current;
            if (n.type === "note") onChange(updateNote(b, n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) }));
            else onChange(moveNode(b, n.id, n.position.x, n.position.y));
          }}
          onEdgeClick={(_, e) => {
            setEdgeSel(e.id);
            onSelect(null);
          }}
          onPaneClick={() => {
            setEdgeSel(null);
            setPending(null);
            onSelect(null);
          }}
          onConnect={onConnect}
          deleteKeyCode={null}
          zoomOnDoubleClick={false}
          minZoom={0.15}
          maxZoom={1.8}
          fitView
          fitViewOptions={fitAll}
          proOptions={{ hideAttribution: true }}
          connectionRadius={40}
          connectionLineStyle={{ stroke: "#ff6b5e", strokeWidth: 2.5, strokeDasharray: "6 6" }}
        >
          <Background id="fine" variant={BackgroundVariant.Dots} gap={26} size={1.3} color="rgba(255,255,255,0.11)" />
          <Background id="marks" variant={BackgroundVariant.Cross} gap={156} size={9} lineWidth={1} color="rgba(255,216,107,0.22)" />
          <Panel position="top-left" className="!m-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={onAddNote} className="desk-tool" title="Yangi izoh qöğozi">
              <StickyNote className="size-4" aria-hidden /> Izoh
            </button>
            <button type="button" onClick={() => flow.fitView({ ...fitAll, duration: 400 })} className="desk-tool">
              <Scan className="size-4" aria-hidden /> Hammasini körsat
            </button>
            <button
              type="button"
              onClick={onToggleMax}
              className="desk-tool"
              aria-pressed={maximized}
              title={maximized ? "Odatiy körinişga qaytiş (Esc)" : "Tergov stolini butun ekranga oçiş"}
            >
              {maximized ? <Minimize className="size-4" aria-hidden /> : <Maximize className="size-4" aria-hidden />}
              {maximized ? "Kiçraytiriş" : "Töliq ekran"}
            </button>
            <button type="button" onClick={() => flow.zoomIn({ duration: 200 })} className="desk-tool !px-2.5" aria-label="Yaqinlaştiriş">
              <ZoomIn className="size-4" aria-hidden />
            </button>
            <button type="button" onClick={() => flow.zoomOut({ duration: 200 })} className="desk-tool !px-2.5" aria-label="Uzoqlaştiriş">
              <ZoomOut className="size-4" aria-hidden />
            </button>
          </Panel>
          {board.nodes.length + board.notes.length <= 2 && (
          <Panel position="bottom-left" className="!m-3 hidden max-w-[52ch] rounded-full bg-night/70 px-3.5 py-1.5 text-[12px] text-white/70 ring-1 ring-white/10 backdrop-blur md:block">
            Kartani bosing: maʼlumotlari öngda. Sariq «+» dan boşqa kartaga ip torting. Izohni ikki marta bosib tahrirlang.
          </Panel>
          )}
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            className="!hidden md:!block"
            style={{ width: 160, height: 108 }}
            nodeColor={(n) =>
              n.type === "note"
                ? "#ffe58f"
                : n.type === "custom"
                  ? "#fbfaf6"
                  : (n.data as EntityNodeData).kind === "cartel"
                    ? "#c084fc"
                    : (n.data as EntityNodeData).kind === "market"
                  ? "#f4f1e8"
                  : (n.data as EntityNodeData).kind === "signal"
                    ? "#ff6b5e"
                    : (n.data as EntityNodeData).kind === "law"
                      ? "#7da2f0"
                      : "#2a52b0"
            }
            bgColor="#0e1a3d"
            maskColor="rgba(3,8,22,0.55)"
            maskStrokeColor="#ffd86b"
            maskStrokeWidth={3}
          />
        </ReactFlow>
        {pending && (
          <StringLabelPicker
            at={pending}
            onCancel={() => setPending(null)}
            onPick={(label) => {
              onChange(addString(boardRef.current, pending.a, pending.b, label));
              setPending(null);
            }}
          />
        )}
      </div>
    </BoardContext.Provider>
  );
}

function StringLabelPicker({ at, onPick, onCancel }: { at: Pending; onPick: (label: string) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  return (
    <div
      role="dialog"
      aria-label="Ip nimani bildiradi?"
      className="absolute z-[60] w-[260px] -translate-x-1/2 -translate-y-1/2 rounded-[12px] bg-sheet p-3 text-ink shadow-[0_24px_60px_-18px_rgb(0_0_0/0.8)] ring-1 ring-black/10"
      style={{ left: at.x, top: at.y }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <p className="text-[12.5px] font-semibold text-ink-soft">Ip nimani bildiradi?</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {STRING_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPick(p)}
            className="rounded-full border border-rule-strong px-2.5 py-1 text-[12.5px] font-medium hover:border-[#ff6b5e] hover:bg-[#ff6b5e]/10"
          >
            {p}
          </button>
        ))}
      </div>
      <form
        className="mt-2 flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onPick(text.trim());
        }}
      >
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Öz sözingiz bilan…"
          aria-label="Ip yorliği"
          className="h-8 min-w-0 flex-1 rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-2 text-[13px] outline-none focus:border-cobalt"
        />
        <button type="submit" className="h-8 rounded-[var(--radius-ctl)] bg-[#ff6b5e] px-2.5 text-[12.5px] font-semibold text-white disabled:opacity-50" disabled={!text.trim()}>
          Ulaş
        </button>
      </form>
      <button type="button" onClick={onCancel} className="mt-1.5 text-[12px] text-ink-faint hover:text-ink">
        Bekor qiliş
      </button>
    </div>
  );
}
