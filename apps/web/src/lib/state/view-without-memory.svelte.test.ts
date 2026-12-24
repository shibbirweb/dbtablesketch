// A page that writes nothing (a version's page, VH-03.2) starts with this browser's layout and
// leaves it, and the diagram's saved view, as they were.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { LayoutState } from "./layout-state.svelte.ts";
import { ViewportState } from "./viewport-state.svelte.ts";

const storedValues = new Map<string, string>();

beforeEach(() => {
  vi.useFakeTimers();
  storedValues.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storedValues.get(key) ?? null,
    setItem: (key: string, value: string) => storedValues.set(key, value),
    removeItem: (key: string) => storedValues.delete(key),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a view that is not remembered", () => {
  test("VH-03.2 the layout is read and never written", () => {
    new LayoutState().setGridStyle("dots");
    const stored = [...storedValues];
    expect(stored).toHaveLength(1);
    const layout = new LayoutState({ isRemembered: false });
    expect(layout.gridStyle).toBe("dots");
    layout.toggleMinimap();
    layout.setGridStyle("lines");
    layout.setCommentsShown(true);
    expect([...storedValues]).toEqual(stored);
  });

  test("VH-03.2 the view is neither saved nor restored without a diagram id", () => {
    const viewport = new ViewportState(null);
    viewport.update({ x: 10, y: 20, zoom: 0.5 });
    vi.runAllTimers();
    expect(viewport.zoom).toBe(0.5);
    expect(storedValues.size).toBe(0);
    expect(viewport.restore()).toBeNull();

    // With one it is, as in the editor.
    const remembered = new ViewportState("shop");
    remembered.update({ x: 10, y: 20, zoom: 0.5 });
    vi.runAllTimers();
    expect(remembered.restore()).toEqual({ x: 10, y: 20, zoom: 0.5 });

    // A canvas that leaves the page for Code saves it at once, so it comes back there (CM-02.2).
    remembered.update({ x: 30, y: 40, zoom: 1 });
    remembered.attach(null);
    expect(remembered.restore()).toEqual({ x: 30, y: 40, zoom: 1 });
  });
});
