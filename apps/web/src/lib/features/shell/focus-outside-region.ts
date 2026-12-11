// Leaving the canvas by keyboard (TH-04.5): Escape inside the canvas focuses the canvas region,
// and Tab or Shift+Tab from the region goes to the next or the previous focus stop outside it,
// past every table, note and button inside, so focus is never kept in the canvas. Both pages.
import { canvasRegionName, editorRegionAttribute, focusRegionItself } from "./region-cycle.ts";

/** Where an element lies against a region, in document order. */
export type RegionPosition = "before" | "inside" | "after";

const tabbableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]",
  "[contenteditable=true]",
].join(", ");

/**
 * The focus stop Tab (`direction` 1) or Shift+Tab (-1) goes to from a region: the first one after
 * it, or the last one before it. `tabbables` are in document order.
 */
export function tabbableOutside<Element>(
  tabbables: readonly Element[],
  positionOf: (element: Element) => RegionPosition,
  direction: 1 | -1,
): Element | undefined {
  if (direction === 1) {
    return tabbables.find((element) => positionOf(element) === "after");
  }
  return tabbables.findLast((element) => positionOf(element) === "before");
}

function regionPositionOf(region: HTMLElement, element: HTMLElement): RegionPosition {
  if (region.contains(element)) {
    return "inside";
  }
  return region.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING
    ? "after"
    : "before";
}

/** Every focus stop on the page Tab reaches, in document order. */
export function pageTabbables(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(tabbableSelector)].filter(
    (element) =>
      element.tabIndex >= 0 &&
      element.closest("[inert]") === null &&
      (element.checkVisibility?.() ?? true),
  );
}

/** Focuses the focus stop outside `region` in `direction`, and returns whether there was one. */
export function focusOutside(region: HTMLElement, direction: 1 | -1): boolean {
  const target = tabbableOutside(
    pageTabbables(),
    (element) => regionPositionOf(region, element),
    direction,
  );
  target?.focus();
  return target !== undefined;
}

/** The region's own keydown: Tab and Shift+Tab with focus on the region itself leave it. */
export function leaveRegionOnTab(event: KeyboardEvent): void {
  const region = event.currentTarget;
  if (
    event.key !== "Tab" ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    !(region instanceof HTMLElement) ||
    event.target !== region
  ) {
    return;
  }
  if (focusOutside(region, event.shiftKey ? -1 : 1)) {
    event.preventDefault();
  }
}

/**
 * Escape inside the canvas, after its own job (closing a line's popup, clearing the selection):
 * focus moves to the canvas region, from where the next Tab leaves the canvas.
 */
export function focusCanvasRegionFromInside(): void {
  const focused = document.activeElement;
  const canvasRegion = document.querySelector<HTMLElement>(
    `[${editorRegionAttribute}=${canvasRegionName}]`,
  );
  if (!canvasRegion || focused === canvasRegion || !canvasRegion.contains(focused)) {
    return;
  }
  focusRegionItself(canvasRegion);
}
