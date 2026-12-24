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

describe("layout state right panel", () => {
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

  test("NV-04.1 the right panel's tab is Issues at first and remembered once chosen", () => {
    const layout = new LayoutState();
    expect(layout.rightPanelTab).toBe("issues");
    layout.setRightPanelTab("history");
    expect(new LayoutState().rightPanelTab).toBe("history");
  });

  test("NV-04.1 closing and opening the panel keeps its tab", () => {
    const layout = new LayoutState();
    layout.setRightPanelTab("history");
    layout.setRightPanelOpen(false);
    layout.setRightPanelOpen(true);
    expect(layout.rightPanelTab).toBe("history");
  });

  test("NV-04.1 a remembered tab that does not exist is Issues", () => {
    storedValues.set("dbtablesketch.editor-layout", JSON.stringify({ rightPanelTab: "comments" }));
    expect(new LayoutState().rightPanelTab).toBe("issues");
  });

  test("NV-04.2 showing a tab opens the closed panel at it", () => {
    const layout = new LayoutState();
    layout.setRightPanelOpen(false);
    layout.showRightPanelTab("history");
    expect(layout.isRightPanelOpen).toBe(true);
    expect(layout.rightPanelTab).toBe("history");
    layout.setRightPanelOpen(false);
    layout.showRightPanelTab("issues");
    expect(layout.isRightPanelOpen).toBe(true);
    expect(layout.rightPanelTab).toBe("issues");
  });
});

describe("layout state views", () => {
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

  test("CM-02.3 CM-01.2 the view and the code editor's width are remembered for the next visit", () => {
    const layout = new LayoutState();
    expect(layout.view).toBe("canvas");
    layout.setView("split");
    layout.setCodeEditorWidth(612.4);
    const nextLayout = new LayoutState();
    expect(nextLayout.shownView).toBe("split");
    expect(nextLayout.codeEditorWidth).toBe(612);
  });

  test("CM-01.2 the code editor keeps at least 280 px", () => {
    const layout = new LayoutState();
    layout.setCodeEditorWidth(90);
    expect(layout.codeEditorWidth).toBe(280);
  });

  test("CV-20.1 presenting shows the canvas, and stopping goes back to the view before", () => {
    const layout = new LayoutState();
    layout.setView("code");
    layout.isPresenting = true;
    expect(layout.shownView).toBe("canvas");
    layout.stopPresenting();
    expect(layout.shownView).toBe("code");
  });
});
