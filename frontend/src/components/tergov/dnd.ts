/* What can be dragged from the left pane onto the board. A mouse uses the browser's drag and drop; a finger
   presses and holds an item for a moment, then drags it: a small chip follows the finger, and letting go
   over the board drops the item there. A quick tap still adds it the usual way. */
import type { BoardEdge, CustomType, EntityRef } from "../../lib/types";

/** an entity may bring the strings that tie it to a card already on the board */
export type DropPayload = { type: "entity"; item: EntityRef; edges?: BoardEdge[] } | { type: "custom"; ctype: CustomType } | { type: "cartel"; ref: string };

export const DND_TYPE = "application/x-tergov";
/** the board listens for this event: detail = { payload, x, y } in screen pixels */
export const TOUCH_DROP = "tergov-touch-drop";
export const DROP_ZONE = "data-tergov-drop";
export type TouchDropDetail = { payload: DropPayload; x: number; y: number };

const HOLD_MS = 280;
const SLOP = 10;

function label(p: DropPayload): string {
  if (p.type === "entity") return p.item.title;
  if (p.type === "cartel") return "Ehtimoliy kartel";
  return "Yangi karta";
}

function startTouch(e: React.TouchEvent, payload: DropPayload) {
  if (e.touches.length !== 1) return;
  const t0 = e.touches[0];
  const from = { x: t0.clientX, y: t0.clientY };
  let at = from;
  let chip: HTMLDivElement | null = null;
  const timer = window.setTimeout(() => {
    chip = document.createElement("div");
    chip.textContent = label(payload);
    chip.style.cssText =
      "position:fixed;z-index:9999;pointer-events:none;max-width:220px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;" +
      "padding:6px 12px;border-radius:999px;background:#ffd86b;color:#14161c;font:600 13px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.35);" +
      "transform:translate(-50%,-140%)";
    document.body.appendChild(chip);
    move(at);
    navigator.vibrate?.(15);
  }, HOLD_MS);

  const move = (p: { x: number; y: number }) => {
    if (chip) {
      chip.style.left = `${p.x}px`;
      chip.style.top = `${p.y}px`;
    }
  };
  const onMove = (ev: TouchEvent) => {
    const t = ev.touches[0];
    at = { x: t.clientX, y: t.clientY };
    if (!chip) {
      // moved before the hold: the finger is scrolling the list
      if (Math.hypot(at.x - from.x, at.y - from.y) > SLOP) end();
      return;
    }
    ev.preventDefault();
    move(at);
  };
  const onEnd = (ev: TouchEvent) => {
    if (chip) {
      ev.preventDefault(); // no click after a drag
      // elementsFromPoint: the drop works through the dimmed backdrop of the small-screen drawer
      const zone = document.elementsFromPoint(at.x, at.y).map((el) => el.closest(`[${DROP_ZONE}]`)).find(Boolean);
      zone?.dispatchEvent(new CustomEvent<TouchDropDetail>(TOUCH_DROP, { detail: { payload, ...at } }));
    }
    end();
  };
  const noMenu = (ev: Event) => chip && ev.preventDefault();
  function end() {
    window.clearTimeout(timer);
    chip?.remove();
    chip = null;
    document.removeEventListener("touchmove", onMove);
    document.removeEventListener("touchend", onEnd);
    document.removeEventListener("touchcancel", onEnd);
    document.removeEventListener("contextmenu", noMenu);
  }
  document.addEventListener("touchmove", onMove, { passive: false });
  document.addEventListener("touchend", onEnd, { passive: false });
  document.addEventListener("touchcancel", onEnd);
  document.addEventListener("contextmenu", noMenu);
}

export function dragProps(payload: DropPayload) {
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(DND_TYPE, JSON.stringify(payload));
      e.dataTransfer.effectAllowed = "copy";
    },
    onTouchStart: (e: React.TouchEvent) => startTouch(e, payload),
    style: { WebkitTouchCallout: "none" } as React.CSSProperties,
  };
}

export function readDrop(e: React.DragEvent): DropPayload | null {
  try {
    const raw = e.dataTransfer.getData(DND_TYPE);
    return raw ? (JSON.parse(raw) as DropPayload) : null;
  } catch {
    return null;
  }
}
