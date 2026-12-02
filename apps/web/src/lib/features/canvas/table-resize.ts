// The width resize from a selected table's corner marks and header edges (TB-11.3), as the design
// preview does it: the box follows the pointer, snapped and never below the name's width, and is
// sent once when the pointer is released (one undo step). Used by the full and collapsed nodes.
import type { Id } from "@dbtablesketch/core-protocol";

import { resizedBox, type ResizeEdge } from "#lib/features/canvas-ui/table-card/table-width.ts";

import type { CanvasState } from "./canvas-state.svelte.ts";

type ResizeStart = {
  tableId: Id;
  /** The table's left edge and width when the gesture starts. */
  box: { x: number; width: number };
  minimumWidth: number;
  snap: (value: number) => number;
};

export function startTableResize(
  event: PointerEvent,
  edge: ResizeEdge,
  canvas: CanvasState,
  start: ResizeStart,
): void {
  event.stopPropagation();
  if (event.button !== 0) {
    return;
  }
  const startClientX = event.clientX;
  let box = start.box;
  let hasMoved = false;
  const move = (moveEvent: PointerEvent) => {
    hasMoved = true;
    const deltaX = (moveEvent.clientX - startClientX) / canvas.zoom;
    box = resizedBox(start.box, edge, deltaX, start.minimumWidth, start.snap);
    canvas.callbacks.showTableBox(start.tableId, box.x, box.width);
  };
  const finish = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    if (hasMoved) {
      void canvas.callbacks.resizeTable(start.tableId, box.x, box.width);
    }
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
}
