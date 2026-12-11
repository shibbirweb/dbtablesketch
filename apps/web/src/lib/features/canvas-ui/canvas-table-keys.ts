// Keys on a focused table (TH-04.2, D4, D7), the same on both pages: Tab and Shift+Tab move
// between tables in reading order (`canvasTabOrder`), a table's comment icons first; past the last
// table (or before the first) focus goes on to the canvas's other stops (notes, group headers,
// the canvas tools) and out of the canvas, so nothing is skipped and focus is never kept. Tab
// from another canvas stop into the tables starts at the first table in reading order (the last
// with Shift+Tab). Enter and Space select the table, Shift+Enter and Shift+Space add it to the
// selection or take it out. Each page says what its table stops are and does the step.
import { pageTabbables } from "#lib/features/shell/focus-outside-region.ts";
import { nextInTabOrder } from "./canvas-tab-order.ts";

/** What a key press on the canvas asks for, or null for the browser's own. */
export type TableKeyStep =
  | { kind: "focus-table"; tableId: string; direction: 1 | -1 }
  | { kind: "focus-element"; element: HTMLElement }
  | { kind: "select"; tableId: string }
  | { kind: "toggle"; tableId: string };

/** How a page's tables are found in its page. */
export interface CanvasTableStops {
  /** The table's focus stop holding `element` (the stop itself or a part of it), or null. */
  tableStopOf(element: Element): HTMLElement | null;
  /** The id of the table a focus stop is. */
  tableIdOf(tableStop: HTMLElement): string;
  /** Every table's id in Tab order, drawn or not. */
  tabOrder(): string[];
}

/** The step a key press on the canvas asks for. */
export function tableKeyStep(event: KeyboardEvent, stops: CanvasTableStops): TableKeyStep | null {
  const target = event.target;
  if (
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    !(target instanceof HTMLElement) ||
    target.closest("[role=dialog], [role=alertdialog], [role=menu]") !== null
  ) {
    return null;
  }
  const tableStop = stops.tableStopOf(target);
  if (event.key === "Enter" || event.key === " ") {
    if (!tableStop || target !== tableStop) {
      return null;
    }
    const tableId = stops.tableIdOf(tableStop);
    return event.shiftKey ? { kind: "toggle", tableId } : { kind: "select", tableId };
  }
  if (event.key !== "Tab") {
    return null;
  }
  const direction = event.shiftKey ? -1 : 1;
  const tabbables = pageTabbables();
  if (tableStop) {
    return tabFromTable(target, tableStop, direction, tabbables, stops);
  }
  // From another stop: the browser's next stop, unless it is a table.
  const position = tabbables.indexOf(target);
  const naturalNext = position === -1 ? undefined : tabbables[position + direction];
  if (!naturalNext || !stops.tableStopOf(naturalNext)) {
    return null;
  }
  const order = stops.tabOrder();
  const tableId = direction === 1 ? order[0] : order.at(-1);
  return tableId === undefined ? null : { kind: "focus-table", tableId, direction };
}

function tabFromTable(
  target: HTMLElement,
  tableStop: HTMLElement,
  direction: 1 | -1,
  tabbables: readonly HTMLElement[],
  stops: CanvasTableStops,
): TableKeyStep | null {
  // A table's own stops (its comment icons) come right after it, as the browser orders them.
  const hasOwnStopAfter = tabbables.some(
    (element) =>
      element !== tableStop &&
      tableStop.contains(element) &&
      (target.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
  );
  if ((direction === 1 && hasOwnStopAfter) || (direction === -1 && target !== tableStop)) {
    return null;
  }
  const nextTableId = nextInTabOrder(stops.tabOrder(), stops.tableIdOf(tableStop), direction);
  if (nextTableId !== undefined) {
    return { kind: "focus-table", tableId: nextTableId, direction };
  }
  const element = stopPastTables(tabbables, direction, stops);
  return element ? { kind: "focus-element", element } : null;
}

/** The first stop after every drawn table, or with `direction` -1 the last one before them. */
function stopPastTables(
  tabbables: readonly HTMLElement[],
  direction: 1 | -1,
  stops: CanvasTableStops,
): HTMLElement | undefined {
  if (direction === 1) {
    const lastTable = tabbables.findLastIndex((element) => stops.tableStopOf(element) !== null);
    return lastTable === -1 ? undefined : tabbables[lastTable + 1];
  }
  const firstTable = tabbables.findIndex((element) => stops.tableStopOf(element) !== null);
  return firstTable > 0 ? tabbables[firstTable - 1] : undefined;
}

/**
 * Waits for an element a pan brings into the page (the real canvas draws only what is in view),
 * on animation frames for at most `timeoutMilliseconds`, then gives up quietly with null.
 */
export function waitForElement<Found extends Element>(
  find: () => Found | null,
  timeoutMilliseconds: number,
): Promise<Found | null> {
  const startedAt = performance.now();
  return new Promise((resolve) => {
    const look = () => {
      const element = find();
      if (element || performance.now() - startedAt > timeoutMilliseconds) {
        resolve(element);
        return;
      }
      requestAnimationFrame(look);
    };
    look();
  });
}
