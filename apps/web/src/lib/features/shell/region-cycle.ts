// F6 and Shift+F6 (TH-04.5): move focus between the editor's regions, the top bar, the left
// panel, the canvas, the right panel and the status bar, on both pages. Each region carries
// `data-editor-region`; the cycle takes the open ones in document order and wraps around. A
// region takes focus only while the cycle puts it there (`tabindex="-1"`, dropped on blur), so a
// click on a panel's empty space still leaves focus on the page, where canvas keys work.

/** The attribute that marks a region; its value names it (`canvas` is the one the cycle enters). */
export const editorRegionAttribute = "data-editor-region";

/** The canvas region's name, whose selected table takes focus in place of the region. */
export const canvasRegionName = "canvas";

/**
 * A selected table on either canvas: the real canvas's Svelte Flow node and the preview's card,
 * both Tab stops.
 */
const selectedTableSelector =
  ".svelte-flow__node.selected[tabindex='0'], [data-table-node][aria-pressed='true']";

/** The text of the code editor, which takes the focus in place of its region (CM-06.4). */
const codeEditorTextSelector = "[data-code-editor] .cm-content";

type RegionLike = { contains(node: Node | null): boolean };

/**
 * The region F6 (`direction` 1) or Shift+F6 (-1) moves to from the region holding `focused`,
 * wrapping around; from outside every region, the first or the last one.
 */
export function regionAfter<Region extends RegionLike>(
  regions: readonly Region[],
  focused: Node | null,
  direction: 1 | -1,
): Region | undefined {
  if (regions.length === 0) {
    return undefined;
  }
  const currentPosition = regions.findIndex((region) => region.contains(focused));
  if (currentPosition === -1) {
    return direction === 1 ? regions[0] : regions[regions.length - 1];
  }
  const nextPosition = (currentPosition + direction + regions.length) % regions.length;
  return regions[nextPosition];
}

/** The open regions on the page, in document order; none of an editor behind compare mode. */
export function editorRegions(root: ParentNode = document): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(`[${editorRegionAttribute}]`)].filter(
    (region) => region.closest("[inert]") === null && (region.checkVisibility?.() ?? true),
  );
}

/**
 * Focuses a region: in the canvas the selected table when there is one, in the code region the
 * editor's text, otherwise the region itself, which takes focus for as long as it keeps it.
 */
export function focusRegion(region: HTMLElement): void {
  if (region.getAttribute(editorRegionAttribute) === canvasRegionName) {
    const selectedTable = region.querySelector<HTMLElement>(selectedTableSelector);
    if (selectedTable) {
      selectedTable.focus();
      return;
    }
  }
  const codeEditorText = region.querySelector<HTMLElement>(codeEditorTextSelector);
  if (codeEditorText) {
    codeEditorText.focus();
    return;
  }
  focusRegionItself(region);
}

/** Focuses the region element, which takes focus for as long as it keeps it. */
export function focusRegionItself(region: HTMLElement): void {
  if (!region.hasAttribute("tabindex")) {
    region.setAttribute("tabindex", "-1");
    region.addEventListener("blur", () => region.removeAttribute("tabindex"), { once: true });
  }
  region.focus();
}

/** F6 and Shift+F6: focuses the next or the previous open region. */
export function focusNextRegion(direction: 1 | -1): void {
  const region = regionAfter(editorRegions(), document.activeElement, direction);
  if (region) {
    focusRegion(region);
  }
}
