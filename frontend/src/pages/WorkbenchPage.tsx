/* Tergov stoli: one case on one screen. Evidence on the left, the board in the middle, the selected
   card's facts on the right. Everything the inspector changes saves itself. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import clsx from "clsx";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  CloudOff,
  FileDown,
  Loader2,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AddPanel } from "../components/tergov/AddPanel";
import { fitAll } from "../components/tergov/fit";
import { addAt, addCustom, addEntities, addNote, addTied, findFree, mergeBoards, nodeId, removeNode, togglePin, updateCustom } from "../components/tergov/board";
import { CartelPanel } from "../components/tergov/CartelPanel";
import type { DropPayload } from "../components/tergov/dnd";
import { BoardCanvas } from "../components/tergov/BoardCanvas";
import { CommandPalette } from "../components/tergov/CommandPalette";
import type { PaletteCommand } from "../components/tergov/CommandPalette";
import { EvidenceList } from "../components/tergov/EvidenceList";
import { isTyping } from "../components/tergov/keys";
import { useEntity } from "../components/tergov/useEntity";
import { CustomEditor, InspectorCard, InspectorHelp } from "../components/tergov/InspectorCard";
import { STATUS_LABEL } from "../components/tergov/labels";
import { useAutosave } from "../components/tergov/useAutosave";
import { useMaximize } from "../components/tergov/useMaximize";
import type { SaveState } from "../components/tergov/useAutosave";
import { ErrorNote, Spinner } from "../components/ui";
import { api, urls } from "../lib/api";
import type { Board, Case, CaseStatus, EntityKind, EntityRef } from "../lib/types";

export function WorkbenchPage() {
  const id = Number(useParams().id);
  const q = useQuery({ queryKey: ["case", id], queryFn: () => api.radar.getCase(id), staleTime: Infinity });
  if (q.isPending) return <Spinner className="m-8 size-6" />;
  if (q.isError)
    return (
      <div className="mx-auto max-w-[720px] p-8">
        <ErrorNote error={q.error} />
        <Link to="/tergov" className="mt-4 inline-block text-[14px] font-medium text-cobalt hover:underline">
          Tergov işlariga qaytiş
        </Link>
      </div>
    );
  return (
    <ReactFlowProvider>
      <Workbench key={q.data.id} initial={q.data} />
    </ReactFlowProvider>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-faint" aria-live="polite">
      {state === "saving" ? (
        <>
          <Loader2 className="size-3.5 animate-spin" aria-hidden /> Saqlanmoqda
        </>
      ) : state === "error" ? (
        <>
          <CloudOff className="size-3.5 text-carmine" aria-hidden /> <span className="text-carmine">Saqlanmadi</span>
        </>
      ) : (
        <>
          <Check className="size-3.5 text-turquoise" aria-hidden /> Saqlandi
        </>
      )}
    </span>
  );
}

const LEFT_W = 300;
const RIGHT_W = 380;
/** a side pane over the full-screen board: slides in from its edge */
const DRAWER = "absolute inset-y-0 z-30 max-w-[86vw] shadow-[0_0_48px_-8px_rgb(0_0_0/0.55)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

/** The handle on a screen edge that opens or closes a side pane in full screen; it rides along the pane's edge. */
function EdgeTab({ side, open, width, onClick, label, dot = false }: { side: "left" | "right"; open: boolean; width: number; onClick: () => void; label: string; dot?: boolean }) {
  const Icon = side === "left" ? (open ? PanelLeftClose : PanelLeftOpen) : open ? PanelRightClose : PanelRightOpen;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      title={open ? `${label}ni yopiş` : `${label}ni oçiş`}
      style={{ [side]: open ? `min(${width}px, 86vw)` : 0 }}
      className={clsx(
        "absolute top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-2 bg-sheet px-1.5 py-3 text-[12px] font-semibold text-ink shadow-lg ring-1 ring-rule transition-[left,right] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-porcelain motion-reduce:transition-none",
        side === "left" ? "rounded-r-[10px]" : "rounded-l-[10px]",
      )}
    >
      <Icon className="size-4" aria-hidden />
      <span className="[writing-mode:vertical-rl]">{label}</span>
      {dot && !open && <span className="size-2 rounded-full bg-saffron" aria-hidden />}
    </button>
  );
}

/** The save state as one small mark, for the top-bar handle in full screen. */
function SaveDot({ state }: { state: SaveState }) {
  if (state === "saving") return <Loader2 className="size-3.5 animate-spin text-ink-faint" aria-label="Saqlanmoqda" />;
  if (state === "error") return <CloudOff className="size-3.5 text-carmine" aria-label="Saqlanmadi" />;
  return <Check className="size-3.5 text-turquoise" aria-label="Saqlandi" />;
}

function Workbench({ initial }: { initial: Case }) {
  const qc = useQueryClient();
  const flow = useReactFlow();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [board, setBoard] = useState<Board>(initial.board);
  const boardRef = useRef(board);
  boardRef.current = board;
  const [selected, setSelected] = useState<string | null>(initial.board.nodes[0]?.id ?? null);
  const [title, setTitle] = useState(initial.title);
  const [status, setStatus] = useState<CaseStatus>(initial.status);

  /** Another tab saved first: take its board and replay this tab's unsaved changes on top. */
  const reload = useCallback(async (local: Board | null, base: Board) => {
    const c = await api.radar.getCase(initial.id);
    autosave.reset(c);
    setBoard(local ? mergeBoards(base, local, c.board) : c.board);
    setTitle(c.title);
    setStatus(c.status);
    toast.info(local ? "Iş boşqa oynada ham özgargan: ikkala özgariş birlaştirildi" : "Iş boşqa oynada özgardi: yangi holat yuklandi");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.id]);
  const autosave = useAutosave(initial, (local, base) => void reload(local, base), () => void qc.invalidateQueries({ queryKey: ["cases"] }));

  useEffect(() => autosave.saveBoard(board), [board, autosave.saveBoard]); // eslint-disable-line react-hooks/exhaustive-deps

  const centre = useCallback(() => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return flow.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }, [flow]);

  const newNote = useCallback(() => {
    const c = centre();
    const spot = findFree(boardRef.current, { x: c.x - 105, y: c.y - 45 });
    const next = addNote(boardRef.current, "", spot.x, spot.y);
    setBoard(next);
    setSelected(next.notes[next.notes.length - 1].id);
  }, [centre]);

  const [busy, setBusy] = useState<string | null>(null);
  const selectedNode = board.nodes.find((n) => n.id === selected) ?? null;

  const focusOn = useCallback(
    (id: string) => {
      setSelected(id);
      const b = boardRef.current;
      const p = b.nodes.find((n) => n.id === id) ?? b.notes.find((n) => n.id === id);
      if (p) void flow.setCenter(p.x + 120, p.y + 45, { zoom: Math.max(flow.getZoom(), 0.9), duration: 400 });
    },
    [flow],
  );

  /** Put entities beside `from` and frame what was added. */
  const place = useCallback(
    (from: string | null, items: EntityRef[], edges: { a: string; b: string; label: string }[]) => {
      const before = boardRef.current;
      const next = addEntities(before, from, items, edges);
      const added = next.nodes.filter((n) => !before.nodes.some((o) => o.id === n.id)).map((n) => n.id);
      setBoard(next);
      if (added.length)
        window.setTimeout(
          () => void flow.fitView({ nodes: [...added, ...(from ? [from] : [])].map((id) => ({ id })), ...fitAll, duration: 450 }),
          80,
        );
      return added.length;
    },
    [flow],
  );

  const expand = async (rel: string) => {
    if (!selectedNode) return;
    setBusy(rel);
    try {
      const x = await api.radar.expand(selectedNode.kind as EntityKind, selectedNode.ref, rel);
      const added = place(selectedNode.id, x.items, x.edges);
      if (added === 0) toast("Hammasi allaqaçon taxtada");
      else if (x.total > x.items.length) toast.success(`${added} ta karta qöşildi (${x.total} tadan eng muhim ${x.items.length} tasi)`);
      else toast.success(`${added} ta karta qöşildi`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Kengaytirib bölmadi");
    } finally {
      setBusy(null);
    }
  };

  const addLaw = (lawRef: string) => {
    if (!selectedNode) return;
    const target = `law:${lawRef}`;
    const added = place(selectedNode.id, [{ kind: "law", ref: lawRef, title: "", subtitle: "" }], [
      { a: selectedNode.id, b: target, label: "modda" },
    ]);
    if (!added) focusOn(target);
  };

  /** where a card goes when it is clicked in rather than dropped: beside the selected card, else mid-board */
  const beside = useCallback(() => {
    const sel = boardRef.current.nodes.find((n) => n.id === selected);
    if (sel) return { x: sel.x + 320, y: sel.y };
    const c = centre();
    return { x: c.x - 120, y: c.y - 45 };
  }, [selected, centre]);

  /** A possible cartel with its members and market, tied by strings, framed in view. */
  const putCartel = useCallback(
    async (ref: string, at?: { x: number; y: number }) => {
      const id = nodeId("cartel", ref);
      if (boardRef.current.nodes.some((n) => n.id === id)) {
        focusOn(id);
        return;
      }
      try {
        const [members, market] = await Promise.all([api.radar.expand("cartel", ref, "members"), api.radar.expand("cartel", ref, "market")]);
        const before = boardRef.current;
        let next = addAt(before, { kind: "cartel", ref, title: "", subtitle: "" }, at ?? beside());
        next = addEntities(next, id, members.items, members.edges);
        next = addEntities(next, id, market.items, market.edges);
        const added = next.nodes.filter((n) => !before.nodes.some((o) => o.id === n.id)).map((n) => ({ id: n.id }));
        setBoard(next);
        setSelected(id);
        window.setTimeout(() => void flow.fitView({ nodes: added, ...fitAll, duration: 450 }), 80);
        toast.success(`Ehtimoliy kartel taxtada: ${members.items.length} aʼzo va bozori`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Kartel qöyilmadi");
      }
    },
    [beside, focusOn, flow],
  );

  /** Anything from the left pane: dropped at a spot, or clicked in beside the selected card. */
  const dropItem = useCallback(
    (p: DropPayload, at?: { x: number; y: number }) => {
      if (p.type === "cartel") return void putCartel(p.ref, at);
      if (p.type === "custom") {
        const next = addCustom(boardRef.current, p.ctype, at ?? beside());
        setBoard(next);
        setSelected(next.nodes[next.nodes.length - 1].id);
        return;
      }
      const id = nodeId(p.item.kind, p.item.ref);
      const edges = p.edges ?? [];
      if (boardRef.current.nodes.some((n) => n.id === id)) {
        const tied = addTied(boardRef.current, p.item, { x: 0, y: 0 }, edges);
        if (tied !== boardRef.current) setBoard(tied);
        return focusOn(id);
      }
      // clicked in with a string: beside the card the string comes from, so the string stays short
      const from = edges.length ? boardRef.current.nodes.find((n) => n.id === edges[0].a) : undefined;
      setBoard(addTied(boardRef.current, p.item, at ?? (from ? { x: from.x + 320, y: from.y } : beside()), edges));
      setSelected(id);
    },
    [putCartel, beside, focusOn],
  );

  const max = useMaximize();
  useEffect(() => {
    if (max.on) return;
    setLeftOpen(false);
    setRightOpen(false);
    setTopOpen(false);
  }, [max.on]);
  const [leftTab, setLeftTab] = useState<"board" | "add" | "cartels">("board");
  /** below the lg breakpoint the left pane is a drawer over the board */
  const [leftOpen, setLeftOpen] = useState(false);
  /** full screen: the board takes the whole screen and the card pane slides in from the right on request */
  const [rightOpen, setRightOpen] = useState(false);
  /** full screen: the top bar hides too and slides down from the top edge on request */
  const [topOpen, setTopOpen] = useState(false);

  const [palette, setPalette] = useState(false);
  const selectedEntity = useEntity(selectedNode?.kind ?? "market", selectedNode?.ref ?? "", selectedNode !== null);
  const paletteExpand = selectedNode && selectedEntity.data ? selectedEntity.data.expand : [];

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !isTyping(e.target)) {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pick = (ref: EntityRef) => {
    const id = `${ref.kind}:${ref.ref}`;
    const from = selectedNode?.id ?? null;
    place(from, [ref], []);
    window.setTimeout(() => focusOn(id), 120);
  };

  const command = (cmd: PaletteCommand) => {
    if (cmd.type === "note") newNote();
    else if (cmd.type === "fit") void flow.fitView({ ...fitAll, duration: 400 });
    else void expand(cmd.rel);
  };

  const [memoBusy, setMemoBusy] = useState(false);
  /** Save what is waiting, then fetch the memo (the summary is written by the AI, so it can take a while). */
  const downloadMemo = async () => {
    setMemoBusy(true);
    try {
      await autosave.flush();
      const res = await fetch(urls.radar.caseMemo(initial.id));
      if (!res.ok) throw new Error(`Server xatosi (${res.status})`);
      const href = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = href;
      a.download = `tergov-${initial.id}.docx`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Xulosa tayyorlanmadi");
    } finally {
      setMemoBusy(false);
    }
  };

  const saveTitle = (t: string) => {
    const clean = t.trim();
    if (!clean) setTitle(initial.title);
    else void autosave.save({ title: clean });
  };

  return (
    <div className={clsx("flex flex-col bg-sheet", max.on ? "fixed inset-0 z-40" : "h-full")}>
      <div
        className={clsx(
          max.on && "absolute inset-x-0 top-0 z-50 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          max.on && (topOpen ? "translate-y-0" : "-translate-y-full"),
        )}
      >
      {max.on && (
        // the handle hangs under the bar and travels with it
        <button
          type="button"
          onClick={() => setTopOpen((o) => !o)}
          aria-expanded={topOpen}
          title={topOpen ? "Yuqori panelni yopiş" : "Yuqori panelni oçiş: iş nomi, holat, qidiruv, xulosa"}
          className="absolute left-1/2 top-full z-10 flex -translate-x-1/2 items-center gap-2 rounded-b-[10px] bg-sheet px-3 py-1 text-[12px] font-semibold text-ink shadow-lg ring-1 ring-rule hover:bg-porcelain"
        >
          {topOpen ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
          Menyu
          <SaveDot state={autosave.state} />
        </button>
      )}
      <div
        className={clsx("flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule bg-sheet px-4 py-2.5 sm:px-6", max.on && "shadow-xl")}
        inert={max.on && !topOpen}
      >
        <Link to="/tergov" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-faint hover:text-ink">
          <ArrowLeft className="size-3.5" aria-hidden /> Işlar
        </Link>
        <span className="text-[13px] font-semibold text-ink-faint tnum">#{initial.id}</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={(e) => saveTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          aria-label="Iş nomi"
          className="min-w-[12ch] flex-1 truncate rounded-[var(--radius-ctl)] bg-transparent px-1.5 py-0.5 font-serif text-[20px] font-semibold outline-none hover:bg-porcelain/60 focus:bg-porcelain/60"
        />
        <label className="flex items-center gap-2 text-[13px] text-ink-soft">
          Holat
          <select
            value={status}
            onChange={(e) => {
              const s = e.target.value as CaseStatus;
              setStatus(s);
              void autosave.save({ status: s });
            }}
            className={clsx(
              "h-8 rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-2 text-[13px] font-medium text-ink",
            )}
          >
            {(Object.keys(STATUS_LABEL) as CaseStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setLeftOpen((o) => !o)}
          aria-expanded={leftOpen}
          className="inline-flex h-8 items-center gap-2 rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-2.5 text-[13px] font-medium text-ink hover:border-ink-faint lg:hidden"
        >
          <PanelLeft className="size-3.5" aria-hidden /> Panel
        </button>
        <button
          type="button"
          onClick={() => setPalette(true)}
          className="inline-flex h-8 items-center gap-2 rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-2.5 text-[13px] text-ink-soft hover:border-ink-faint hover:text-ink"
        >
          <Search className="size-3.5" aria-hidden /> Qidiruv
          <kbd className="rounded border border-rule px-1 font-sans text-[11px] text-ink-faint">Ctrl K</kbd>
        </button>
        <button
          type="button"
          onClick={() => void downloadMemo()}
          disabled={memoBusy}
          title="Taxtadagi faktlar, manbalar, iplar va izohlar hamda AI yozgan qisqa xulosa"
          className="inline-flex h-8 items-center gap-2 rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-2.5 text-[13px] font-medium text-ink hover:border-ink-faint disabled:opacity-60"
        >
          {memoBusy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <FileDown className="size-3.5" aria-hidden />}
          {memoBusy ? "Tayyorlanmoqda…" : "Xulosa (DOCX)"}
        </button>
        <SaveBadge state={autosave.state} />
      </div>
      </div>
      <CommandPalette
        open={palette}
        onOpenChange={setPalette}
        expand={paletteExpand}
        selectedTitle={selectedEntity.data && selectedNode ? selectedEntity.data.title : null}
        onPick={pick}
        onCommand={command}
      />
      <div
        className={clsx(
          "min-h-0 flex-1",
          max.on ? "relative overflow-hidden" : "overflow-y-auto lg:grid lg:grid-cols-[250px_minmax(0,1fr)_360px] lg:overflow-hidden",
        )}
      >
        {leftOpen && !max.on && <div className="fixed inset-0 z-40 bg-night/30 lg:hidden" onClick={() => setLeftOpen(false)} aria-hidden />}
        {max.on && (
          <>
            <EdgeTab side="left" open={leftOpen} width={LEFT_W} onClick={() => setLeftOpen((o) => !o)} label="Panel" />
            <EdgeTab side="right" open={rightOpen} width={RIGHT_W} onClick={() => setRightOpen((o) => !o)} label="Karta" dot={selected !== null} />
          </>
        )}
        <aside
          className={clsx(
            "min-h-0 flex-col border-r border-rule bg-sheet",
            max.on
              ? clsx(DRAWER, "left-0 flex", leftOpen ? "translate-x-0" : "-translate-x-full")
              : clsx("lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none", leftOpen ? "fixed inset-y-0 left-0 z-50 flex w-[min(300px,86vw)] shadow-2xl" : "hidden"),
          )}
          style={max.on ? { width: LEFT_W } : undefined}
          inert={max.on && !leftOpen}
          aria-label="Çap panel"
        >
          <div className="grid grid-cols-3 gap-1 border-b border-rule p-2" role="tablist" aria-label="Çap panel bölimlari">
            {(
              [
                ["board", `Taxtada ${board.nodes.length}`],
                ["add", "Qöşiş"],
                ["cartels", "Kartellar"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={leftTab === key}
                onClick={() => setLeftTab(key)}
                className={clsx(
                  "h-8 rounded-[var(--radius-ctl)] text-[12.5px] font-semibold",
                  leftTab === key ? "bg-ink text-white" : "text-ink-soft hover:bg-porcelain hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" role="tabpanel">
            {leftTab === "board" ? (
              <EvidenceList
                board={board}
                selected={selected}
                onFocus={(id) => {
                  focusOn(id);
                  setLeftOpen(false);
                }}
              />
            ) : leftTab === "add" ? (
              <AddPanel
                board={board}
                onAdd={(p) => {
                  dropItem(p);
                  setLeftOpen(false);
                }}
              />
            ) : (
              <CartelPanel
                board={board}
                onPut={(ref) => {
                  void putCartel(ref);
                  setLeftOpen(false);
                }}
              />
            )}
          </div>
        </aside>
        <div className={max.on ? "h-full" : "h-[62dvh] min-h-0 lg:h-auto"}>
          <BoardCanvas
            board={board}
            selected={selected}
            onSelect={setSelected}
            onChange={setBoard}
            onAddNote={newNote}
            onDropItem={(p, at) => {
              dropItem(p, at);
              setLeftOpen(false);
            }}
            maximized={max.on}
            onToggleMax={max.toggle}
            wrapRef={wrapRef}
          />
        </div>
        <aside
          className={clsx(
            "min-h-0 border-l border-rule bg-sheet",
            max.on ? clsx(DRAWER, "right-0 overflow-y-auto", rightOpen ? "translate-x-0" : "translate-x-full") : "lg:overflow-y-auto",
          )}
          style={max.on ? { width: RIGHT_W } : undefined}
          inert={max.on && !rightOpen}
          aria-label="Kartoçka"
        >
          {selectedNode?.kind === "custom" ? (
            <CustomEditor
              key={selectedNode.id}
              node={selectedNode}
              onChange={(patch) => setBoard(updateCustom(boardRef.current, selectedNode.id, patch))}
              onRemove={() => {
                setBoard(removeNode(boardRef.current, selectedNode.id));
                setSelected(null);
              }}
              onTogglePin={() => setBoard(togglePin(boardRef.current, selectedNode.id))}
            />
          ) : selectedNode ? (
            <InspectorCard
              key={selectedNode.id}
              node={selectedNode}
              busy={busy}
              onExpand={(rel) => void expand(rel)}
              onAddLaw={addLaw}
              onRemove={() => {
                setBoard(removeNode(boardRef.current, selectedNode.id));
                setSelected(null);
              }}
              onTogglePin={() => setBoard(togglePin(boardRef.current, selectedNode.id))}
            />
          ) : (
            <InspectorHelp note={selected !== null} />
          )}
        </aside>
      </div>
    </div>
  );
}
