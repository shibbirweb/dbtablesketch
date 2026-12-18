// What the design preview draws of each table (CV-22.1, CV-25.2, CV-25.3): the canvas `...`
// menu's choice, and with Optimized view on, the lower of it and the zoom's level of detail
// (PF-01.2), at the real canvas's cut-offs. With Optimized view off the zoom changes nothing.
import { detailForZoom } from "#lib/features/canvas/canvas-geometry.ts";
import type { ColumnDisplay } from "#lib/state/layout-state.svelte.ts";

/** From most to least drawn. */
const columnDisplaysByAmount: ColumnDisplay[] = ["all", "keys", "names"];

/** The column display each level of detail draws with Optimized view on: full, keys, names. */
function columnDisplayForZoom(zoom: number): ColumnDisplay {
  const detail = detailForZoom(zoom, true);
  if (detail === "full") {
    return "all";
  }
  return detail === "keys" ? "keys" : "names";
}

export function shownColumnDisplay(
  columnDisplay: ColumnDisplay,
  zoom: number,
  isOptimizedViewOn: boolean,
): ColumnDisplay {
  if (!isOptimizedViewOn) {
    return columnDisplay;
  }
  const zoomDisplay = columnDisplayForZoom(zoom);
  return columnDisplaysByAmount.indexOf(zoomDisplay) > columnDisplaysByAmount.indexOf(columnDisplay)
    ? zoomDisplay
    : columnDisplay;
}
