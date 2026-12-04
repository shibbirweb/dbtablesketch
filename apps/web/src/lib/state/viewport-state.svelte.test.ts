// ViewportState's fit to view: the whole box with a margin, between the design preview's 45% and
// 100%, centred (CV-17.1).
import { describe, expect, test } from "vitest";

import { lowestFitZoom, ViewportState, type Viewport } from "./viewport-state.svelte.ts";

/** A 1000 by 800 canvas whose driver records where each fit sends the view. */
function fittedView() {
  const viewport = new ViewportState("fit-to-view");
  const moves: Viewport[] = [];
  viewport.attach({ setViewport: (move) => moves.push(move) });
  viewport.resize(1000, 800);
  return { viewport, moves };
}

describe("fit to view", () => {
  test("CV-17.1 a diagram that fits above 45% is shown whole with the margin, centred", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: 100, y: 200, w: 1808, h: 400 }, true);
    const move = moves.at(-1)!;
    expect(move.zoom).toBeCloseTo((1000 - 96) / 1808, 5);
    expect(move.x + (100 + 1808 / 2) * move.zoom).toBeCloseTo(500, 5);
    expect(move.y + (200 + 400 / 2) * move.zoom).toBeCloseTo(400, 5);
  });

  test("CV-17.1 a larger diagram stops at 45%, as in the design preview, centred", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: -500, y: 0, w: 9000, h: 6000 }, true);
    const move = moves.at(-1)!;
    expect(lowestFitZoom).toBe(0.45);
    expect(move.zoom).toBe(0.45);
    expect(move.x + (-500 + 9000 / 2) * move.zoom).toBeCloseTo(500, 5);
    expect(move.y + (6000 / 2) * move.zoom).toBeCloseTo(400, 5);
  });

  test("CV-17.1 a small diagram is not zoomed in past 100%", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: 0, y: 0, w: 200, h: 100 }, true);
    expect(moves.at(-1)!.zoom).toBe(1);
  });
});
