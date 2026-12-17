// The server dashboard's virtual grid (DM-01.8, as PF-01.3): with hundreds of diagrams only the
// card rows in view, and one more on each side, are in the page, through the window the long lists
// beside the canvas use (`shell/virtual-window.ts`). The rows above and below are space worked out
// from each row's height, as measured once drawn or estimated until then. Since only drawn cards
// exist, thumbnails load for the cards in view and the next row only.
import { rowOffsets, visibleRows } from "#lib/features/shell/virtual-window.ts";

/** The gap between two cards, across and down (`gap-4`), in pixels. */
export const dashboardCardGap = 16;
/** The rows drawn beyond the view on each side. */
export const dashboardOverscanRows = 1;
/**
 * Up to this many diagrams every card is drawn, as before the window: a usual dashboard stays in
 * the page whole (find in page), and still far fewer than 60 cards.
 */
export const dashboardDrawnWhole = 24;

/** The viewport widths where the grid gets its second and third column (`sm:` and `lg:`). */
const twoColumnsFrom = 640;
const threeColumnsFrom = 1024;

/**
 * The grid's columns, at the breakpoints of its Tailwind classes (`sm:grid-cols-2
 * lg:grid-cols-3`). Those are media queries, so this takes the viewport's width
 * (`window.innerWidth`, the width media queries read), not the grid's.
 */
export function columnsFor(viewportWidth: number): number {
  if (viewportWidth >= threeColumnsFrom) {
    return 3;
  }
  if (viewportWidth >= twoColumnsFrom) {
    return 2;
  }
  return 1;
}

/** The shown diagrams cut into the grid's rows, in order. */
export function cardRows<Diagram>(diagrams: readonly Diagram[], columns: number): Diagram[][] {
  const columnCount = Math.max(1, Math.floor(columns));
  const rows: Diagram[][] = [];
  for (let start = 0; start < diagrams.length; start += columnCount) {
    rows.push(diagrams.slice(start, start + columnCount));
  }
  return rows;
}

/**
 * A card row's height until one is measured: a card without a description, its thumbnail at
 * 16 by 10 of the card's width (`diagram-thumbnail.svelte`) under a one-line name and the two
 * one-line rows of dialect and times (`diagram-card.svelte`).
 */
export function estimatedRowHeight(gridWidth: number, columns: number): number {
  const columnCount = Math.max(1, Math.floor(columns));
  const cardWidth = Math.max(0, (gridWidth - dashboardCardGap * (columnCount - 1)) / columnCount);
  const cardBorders = 2;
  const thumbnailHeight = ((cardWidth - cardBorders) * 10) / 16 + 1;
  // p-4 around: a 24 pixel name, then 4 + 4 + 16 for the dialect row and 4 + 16 for the times.
  const textHeight = 16 + 24 + 4 + 4 + 16 + 4 + 16 + 16;
  return Math.round(cardBorders + thumbnailHeight + textHeight);
}

/** Where each card row starts, its gap below it included; the last entry is the whole run. */
export function cardRowOffsets(rowCount: number, heightOf: (rowIndex: number) => number): number[] {
  const rowIndexes = Array.from({ length: rowCount }, (_, rowIndex) => rowIndex);
  return rowOffsets(rowIndexes, (rowIndex) => heightOf(rowIndex) + dashboardCardGap);
}

export type DashboardGridWindow = {
  /** The first row drawn. */
  startRow: number;
  /** One past the last row drawn. */
  endRow: number;
  /** The space above the drawn rows, the grid's top padding. */
  spaceAbove: number;
  /** The space below the drawn rows, the grid's bottom padding. */
  spaceBelow: number;
};

/**
 * The rows to draw for the part of the grid in view (`viewTop` from the grid's top, `viewHeight`
 * tall): those in view and one more on each side. Every row is drawn up to `dashboardDrawnWhole`
 * diagrams. The drawn rows sit in the grid as they always did (one CSS grid, `gap-4`), with the
 * rows not drawn as padding above and below.
 */
export function dashboardGridWindow({
  offsets,
  cardCount,
  viewTop,
  viewHeight,
}: {
  offsets: readonly number[];
  cardCount: number;
  viewTop: number;
  viewHeight: number;
}): DashboardGridWindow {
  const rowCount = offsets.length - 1;
  if (cardCount <= dashboardDrawnWhole || rowCount <= 0) {
    return { startRow: 0, endRow: Math.max(0, rowCount), spaceAbove: 0, spaceBelow: 0 };
  }
  const { start, end } = visibleRows(
    offsets,
    Math.max(0, viewTop),
    Math.max(0, viewHeight),
    dashboardOverscanRows,
  );
  return {
    startRow: start,
    endRow: end,
    // The gap after the last row above stays in the padding, so the first drawn row starts where
    // it would in the whole grid; the last row has no gap below it, as in the whole grid.
    spaceAbove: offsets[start]!,
    spaceBelow: offsets[rowCount]! - offsets[end]!,
  };
}
