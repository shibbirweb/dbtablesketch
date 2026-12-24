// The docs' "Show on canvas" in the editor (DC-07.3, CO-16.2): it shows once what its address asks for,
// whether it was open behind the docs or opens with the address, and takes it off the address, so a
// reload or Back leaves the view alone.
import { tick, untrack } from "svelte";

import { replaceState } from "$app/navigation";
import { page } from "$app/state";

import { takeShownOnCanvas, type ShownOnCanvas } from "./show-on-canvas-address.ts";

/**
 * Called while an editor is made: shows what its address asks for, now and each time the docs lead
 * back with another one. `isReady` says that the canvas shows and has the diagram.
 */
export function followShowOnCanvas({
  isReady,
  show,
}: {
  isReady: () => boolean;
  show: (shown: ShownOnCanvas) => void;
}): void {
  let lastAddress: typeof page.url | null = null;

  async function showOnce(taken: { shown: ShownOnCanvas; address: URL }) {
    await tick();
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    void replaceState(taken.address, page.state);
    // The canvas learns its size and starts its view in the frame after the one that shows it, and the
    // router moves the focus when it is done.
    requestAnimationFrame(() => requestAnimationFrame(() => show(taken.shown)));
  }

  $effect(() => {
    const pageAddress = page.url;
    if (!isReady() || pageAddress === lastAddress) {
      return;
    }
    lastAddress = pageAddress;
    // The browser's address, since `page.url` keeps what was taken off it.
    const taken = takeShownOnCanvas(location.href);
    if (taken !== null) {
      untrack(() => void showOnce(taken));
    }
  });
}
