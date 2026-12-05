import { describe, expect, test } from "vitest";

import { LayoutState } from "./layout-state.svelte.ts";

describe("layout state presentation mode", () => {
  test("CV-20.1 stopping presentation leaves the mode and resets the drawings", () => {
    const layout = new LayoutState();
    layout.isPresenting = true;
    layout.presentation.tool = "pen";
    layout.presentation.startStroke("pen", { x: 0, y: 0 }, 1);
    layout.presentation.extendStroke({ x: 20, y: 0 });
    layout.presentation.finishStroke();
    expect(layout.presentation.strokes).toHaveLength(1);

    layout.stopPresenting();

    expect(layout.isPresenting).toBe(false);
    expect(layout.presentation.strokes).toHaveLength(0);
    expect(layout.presentation.tool).toBe("laser");
  });

  test("CV-20.1 presenting is not remembered between visits", () => {
    const layout = new LayoutState();
    layout.isPresenting = true;
    layout.toggleMinimap();
    expect(new LayoutState().isPresenting).toBe(false);
  });
});
