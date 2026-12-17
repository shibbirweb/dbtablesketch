import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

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

describe("layout state memory panel", () => {
  beforeEach(() => {
    const storedValues = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storedValues.get(key) ?? null,
      setItem: (key: string, value: string) => storedValues.set(key, value),
      removeItem: (key: string) => storedValues.delete(key),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("PF-02.1 the memory panel is off by default", () => {
    expect(new LayoutState().isMemoryPanelShown).toBe(false);
  });

  test("PF-02.1 turning the memory panel on is remembered for the next visit", () => {
    const layout = new LayoutState();
    layout.toggleMemoryPanel();
    expect(layout.isMemoryPanelShown).toBe(true);
    expect(new LayoutState().isMemoryPanelShown).toBe(true);

    layout.toggleMemoryPanel();
    expect(new LayoutState().isMemoryPanelShown).toBe(false);
  });
});

describe("layout state comments collapsed", () => {
  const storedValues = new Map<string, string>();

  beforeEach(() => {
    storedValues.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storedValues.get(key) ?? null,
      setItem: (key: string, value: string) => storedValues.set(key, value),
      removeItem: (key: string) => storedValues.delete(key),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("DM-05.5 a collapsed diagram hides comments without changing the remembered choice", () => {
    const layout = new LayoutState();
    layout.setCommentsShown(true);

    layout.showCommentsAsDiagramSays(true);
    expect(layout.areCommentsShown).toBe(false);

    // Another layout change writes the layout again: the remembered choice stays on.
    layout.toggleMinimap();
    expect(new LayoutState().areCommentsShown).toBe(true);
  });

  test("DM-05.5 off brings back the remembered choice", () => {
    const layout = new LayoutState();
    layout.setCommentsShown(true);
    layout.showCommentsAsDiagramSays(true);

    layout.showCommentsAsDiagramSays(false);
    expect(layout.areCommentsShown).toBe(true);
  });
});
