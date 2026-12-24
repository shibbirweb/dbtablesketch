// The real canvas's keys on tables (TH-04.2, D4, D7): the shared `tableKeyStep` over the light
// index, so Tab reaches every table in reading order, drawn or not. A table out of view (or partly
// out) is first brought to the middle of the view at the current zoom, and focus waits for its
// node, which the canvas draws only once it is in view. Enter and Space select the table and
// open it in the Tables list, Shift+Enter and Shift+Space add it to the selection or take it out.
import type { Id, IndexEntry, Rect } from "@dbtablesketch/core-protocol";

import { canvasTabOrder, canvasTabRowTolerance } from "#lib/features/canvas-ui/canvas-tab-order.ts";
import {
  tableKeyStep,
  waitForElement,
  type CanvasTableStops,
} from "#lib/features/canvas-ui/canvas-table-keys.ts";
import { editorRegionAttribute } from "#lib/features/shell/region-cycle.ts";

/** Every table node type's wrapper, the table's focus stop on the real canvas. */
const tableNodeSelector = ["table", "table-keys", "table-compact", "table-collapsed"]
  .map((type) => `.svelte-flow__node-${type}`)
  .join(", ");

/** How long focus waits for a table a pan brings into view. */
const drawWaitMilliseconds = 1500;

export interface CanvasKeyboardContext {
  /** The canvas's root element: table nodes are found inside it. */
  root: HTMLElement;
  tables(): readonly IndexEntry[];
  viewRect(): Rect;
  centerOn(box: Rect): void;
  select(tableId: Id): void;
  toggle(tableId: Id): void;
  revealTableInList(tableId: Id): void;
}

/**
 * The page's keydown (capture): Tab, Enter and Space on and between tables, and Tab into the
 * tables from any stop before or after them. A region itself keeps its own Tab (TH-04.5). A canvas
 * behind compare mode (VH-05.4) leaves every key to the one in front.
 */
export function handleCanvasKeyboard(event: KeyboardEvent, context: CanvasKeyboardContext): void {
  if (context.root.closest("[inert]") !== null) {
    return;
  }
  if (event.target instanceof Element && event.target.matches(`[${editorRegionAttribute}]`)) {
    return;
  }
  const stops: CanvasTableStops = {
    tableStopOf: (element) => element.closest<HTMLElement>(tableNodeSelector),
    tableIdOf: (tableStop) => tableStop.dataset.id ?? "",
    tabOrder: () => canvasTabOrder(context.tables(), canvasTabRowTolerance),
  };
  const step = tableKeyStep(event, stops);
  if (!step) {
    return;
  }
  event.preventDefault();
  if (step.kind === "select") {
    context.select(step.tableId);
    context.revealTableInList(step.tableId);
  } else if (step.kind === "toggle") {
    context.toggle(step.tableId);
  } else if (step.kind === "focus-element") {
    step.element.focus();
  } else {
    void focusTable(step.tableId, context);
  }
}

async function focusTable(tableId: Id, context: CanvasKeyboardContext): Promise<void> {
  const entry = context.tables().find((table) => table.id === tableId);
  if (!entry) {
    return;
  }
  const box = { x: entry.x, y: entry.y, w: entry.w, h: entry.h };
  if (!isInside(box, context.viewRect())) {
    context.centerOn(box);
  }
  const node = await waitForElement(
    () =>
      context.root.querySelector<HTMLElement>(
        `.svelte-flow__node[data-id="${CSS.escape(tableId)}"]`,
      ),
    drawWaitMilliseconds,
  );
  // The pane never scrolls: the view moves by its transform only.
  node?.focus({ preventScroll: true });
}

function isInside(box: Rect, view: Rect): boolean {
  return (
    box.x >= view.x &&
    box.y >= view.y &&
    box.x + box.w <= view.x + view.w &&
    box.y + box.h <= view.y + view.h
  );
}
