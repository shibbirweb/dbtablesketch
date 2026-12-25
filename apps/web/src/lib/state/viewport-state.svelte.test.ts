// ViewportState's fit to view: the whole box with the design preview's margins (40 px across, 64
// px down), between its 45% and 100%, centred 24 diagram units high as it centres (CV-17.1).
import { afterEach, describe, expect, test, vi } from "vitest";

import { lowestFitZoom, ViewportState, type Viewport } from "./viewport-state.svelte.ts";

/** A 1000 by 800 canvas whose driver records where each fit sends the view. */
function fittedView() {
  const viewport = new ViewportState("fit-to-view");
  const moves: Viewport[] = [];
  viewport.attach({ setViewport: (move) => moves.push(move), isLargeDiagram: () => false });
  viewport.resize(1000, 800);
  return { viewport, moves };
}

test("VH-08.2 a view that is not saved starts where it is told, or nowhere", () => {
  const startView = { x: 10, y: -20, zoom: 0.5 };
  expect(new ViewportState(null, startView).restore()).toEqual(startView);
  expect(new ViewportState(null).restore()).toBeNull();
});

describe("fit to view", () => {
  test("CV-17.1 a wide diagram that fits above 45% leaves 40 px on each side, centred", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: 100, y: 200, w: 1808, h: 400 }, true);
    const move = moves.at(-1)!;
    expect(move.zoom).toBeCloseTo((1000 - 80) / 1808, 5);
    expect(move.x + (100 + 1808 / 2) * move.zoom).toBeCloseTo(500, 5);
    expect(move.y + (200 + 400 / 2 + 24) * move.zoom).toBeCloseTo(400, 5);
  });

  test("CV-17.1 a tall diagram that fits above 45% leaves 64 px above and below", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: 0, y: -300, w: 400, h: 1344 }, true);
    const move = moves.at(-1)!;
    expect(move.zoom).toBeCloseTo((800 - 128) / 1344, 5);
    expect(move.x + (400 / 2) * move.zoom).toBeCloseTo(500, 5);
    expect(move.y + (-300 + 1344 / 2 + 24) * move.zoom).toBeCloseTo(400, 5);
  });

  test("CV-17.1 a larger diagram stops at 45%, as in the design preview, centred", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: -500, y: 0, w: 9000, h: 6000 }, true);
    const move = moves.at(-1)!;
    expect(lowestFitZoom).toBe(0.45);
    expect(move.zoom).toBe(0.45);
    expect(move.x + (-500 + 9000 / 2) * move.zoom).toBeCloseTo(500, 5);
    expect(move.y + (6000 / 2 + 24) * move.zoom).toBeCloseTo(400, 5);
  });

  test("CV-17.1 a small diagram is not zoomed in past 100%", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: 0, y: 0, w: 200, h: 100 }, true);
    expect(moves.at(-1)!.zoom).toBe(1);
  });
});

describe("a box in the middle of the view", () => {
  /** A 1000 by 800 canvas at 0, 0, with how long each move takes. */
  function viewWithDurations(isLargeDiagram: boolean) {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    const viewport = new ViewportState(null);
    const durations: number[] = [];
    viewport.attach({
      setViewport: (_move, duration) => durations.push(duration),
      isLargeDiagram: () => isLargeDiagram,
    });
    viewport.resize(1000, 800);
    return { viewport, durations };
  }
  afterEach(() => vi.unstubAllGlobals());

  test("CM-07.2 the view glides to a box up to two screens away in a large diagram", () => {
    const { viewport, durations } = viewWithDurations(true);
    viewport.centerOn({ x: 2300, y: 300, w: 200, h: 100 });
    expect(durations).toEqual([180]);
  });

  test("CM-07.2 the view glides to a box at any distance in a small diagram", () => {
    const { viewport, durations } = viewWithDurations(false);
    viewport.centerOn({ x: 9000, y: 300, w: 200, h: 100 });
    viewport.centerOn({ x: 300, y: 9000, w: 200, h: 100 });
    expect(durations).toEqual([180, 180]);
  });

  test("CM-03.6 the view goes at once to a box further away in a large diagram", () => {
    const { viewport, durations } = viewWithDurations(true);
    viewport.centerOn({ x: 9000, y: 300, w: 200, h: 100 });
    viewport.centerOn({ x: 300, y: 9000, w: 200, h: 100 });
    expect(durations).toEqual([0, 0]);
  });
});
