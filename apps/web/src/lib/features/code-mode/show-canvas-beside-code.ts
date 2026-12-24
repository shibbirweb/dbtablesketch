// Show on canvas (DC-07.3, CO-16.2) while only the code is on the page: the canvas comes back first.
import { tick } from "svelte";

import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Runs `show` with a canvas on the page: at once, or once Split, or Canvas without room, has it. */
export async function withCanvasShown(
  layout: Pick<LayoutState, "shownView" | "isSplitOffered" | "setView">,
  show: () => void,
): Promise<void> {
  if (layout.shownView === "code") {
    layout.setView(layout.isSplitOffered ? "split" : "canvas");
    await tick();
    // The canvas hears its size after its first frame, and centers with it.
    await nextFrame();
    await nextFrame();
  }
  show();
}
