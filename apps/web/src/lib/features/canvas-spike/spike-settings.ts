// SPIKE-01 (#305): the spike page's settings, read from the URL so Playwright can run every
// combination: `?tables=2000&setup=culled&full=0.5&keys=0.25&detail=keys&handles=precomputed`.
import type { Detail } from "@dbtablesketch/core-protocol";

export type SpikeSetup = "plain" | "culled";

export type SpikeSettings = {
  tableCount: number;
  /** plain: every table into Svelte Flow at full detail; culled: the viewport subscription. */
  setup: SpikeSetup;
  /** Zoom at and above which tables are drawn in full, and at and above which keys are drawn. */
  fullDetailCutoff: number;
  keysDetailCutoff: number;
  /** Always this level, whatever the zoom (for finding the cut-offs). */
  forcedDetail: Detail | null;
  /** Handles given to Svelte Flow up front, so it can cull nodes it has never measured. */
  hasPrecomputedHandles: boolean;
  hasParentGroups: boolean;
  onlyRenderVisibleElements: boolean;
  /** Milliseconds between viewport.set requests during a gesture. */
  viewportThrottleMilliseconds: number;
  /** The starting zoom, centered on the diagram. */
  initialZoom: number;
};

export function readSpikeSettings(searchParams: { get(name: string): string | null }): SpikeSettings {
  const setup = searchParams.get("setup") === "plain" ? "plain" : "culled";
  const detail = searchParams.get("detail");
  return {
    tableCount: Number(searchParams.get("tables") ?? 500),
    setup,
    fullDetailCutoff: Number(searchParams.get("full") ?? 0.5),
    keysDetailCutoff: Number(searchParams.get("keys") ?? 0.25),
    forcedDetail: detail === "full" || detail === "keys" || detail === "compact" ? detail : null,
    hasPrecomputedHandles: (searchParams.get("handles") ?? (setup === "plain" ? "measured" : "precomputed")) === "precomputed",
    hasParentGroups: searchParams.get("parents") !== "0",
    onlyRenderVisibleElements: searchParams.get("visible") !== "0",
    viewportThrottleMilliseconds: Number(searchParams.get("throttle") ?? 100),
    initialZoom: Number(searchParams.get("zoom") ?? 1),
  };
}

export function detailForZoom(settings: SpikeSettings, zoom: number): Detail {
  if (settings.forcedDetail) {
    return settings.forcedDetail;
  }
  if (zoom >= settings.fullDetailCutoff) {
    return "full";
  }
  return zoom >= settings.keysDetailCutoff ? "keys" : "compact";
}
