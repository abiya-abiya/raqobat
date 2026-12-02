/* What can be dragged from the left pane onto the board. */
import type { CustomType, EntityRef } from "../../lib/types";

export type DropPayload = { type: "entity"; item: EntityRef } | { type: "custom"; ctype: CustomType } | { type: "cartel"; ref: string };

export const DND_TYPE = "application/x-tergov";

export function dragProps(payload: DropPayload) {
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(DND_TYPE, JSON.stringify(payload));
      e.dataTransfer.effectAllowed = "copy";
    },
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
