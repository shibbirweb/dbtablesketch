import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { withCanvasShown } from "./show-canvas-beside-code.ts";

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (draw: () => void) => setTimeout(draw));
});
afterEach(() => vi.unstubAllGlobals());

test.each([
  { shownView: "canvas", isSplitOffered: true, chosen: [] },
  { shownView: "split", isSplitOffered: true, chosen: [] },
  { shownView: "code", isSplitOffered: true, chosen: ["split"] },
  { shownView: "code", isSplitOffered: false, chosen: ["canvas"] },
] as const)(
  "DC-07.3 Show on canvas has a canvas, from $shownView (room for Split: $isSplitOffered)",
  async ({ shownView, isSplitOffered, chosen }) => {
    const done: string[] = [];
    await withCanvasShown({ shownView, isSplitOffered, setView: (view) => done.push(view) }, () =>
      done.push("shown"),
    );
    expect(done).toEqual([...chosen, "shown"]);
  },
);
