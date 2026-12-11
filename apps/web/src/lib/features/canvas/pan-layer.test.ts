import { describe, expect, test } from "vitest";

import { PanLayer } from "./pan-layer.ts";

describe("PanLayer", () => {
  test("PF-01.4 a pan at one zoom makes the viewport a layer of its own from its first step", () => {
    const panLayer = new PanLayer();
    panLayer.start(0.15);
    expect(panLayer.isLayeredAfterMove(0.15)).toBe(true);
    expect(panLayer.isLayeredAfterMove(0.15)).toBe(true);
  });

  test("PF-01.4 a move that changes the zoom leaves the viewport painted with its contents until it ends", () => {
    const panLayer = new PanLayer();
    panLayer.start(1);
    expect(panLayer.isLayeredAfterMove(1)).toBe(true);
    expect(panLayer.isLayeredAfterMove(1.1)).toBe(false);
    expect(panLayer.isLayeredAfterMove(1)).toBe(false);
  });

  test("PF-01.4 the next move starts again from its own zoom", () => {
    const panLayer = new PanLayer();
    panLayer.start(1);
    panLayer.isLayeredAfterMove(0.5);
    panLayer.start(0.5);
    expect(panLayer.isLayeredAfterMove(0.5)).toBe(true);
  });
});
