import { describe, expect, test } from "vitest";

import { contentBoundsOf, minimapBoundsAround, minimapViewFrame } from "./minimap-geometry.ts";

describe("minimap geometry", () => {
  test("CV-04.1 shows every shape with a 60 unit margin", () => {
    const contentBounds = contentBoundsOf([
      { x: 100, y: 40, width: 200, height: 120 },
      { x: -80, y: 300, width: 160, height: 60 },
    ]);
    expect(contentBounds).toEqual({ x: -80, y: 40, width: 380, height: 320 });
    expect(minimapBoundsAround(contentBounds)).toEqual({
      x: -140,
      y: -20,
      width: 500,
      height: 440,
    });
  });

  test("CV-04.1 an empty diagram shows the preview's 800 by 600 box", () => {
    expect(contentBoundsOf([])).toEqual({ x: 0, y: 0, width: 800, height: 600 });
  });

  test("CV-04.1 the view frame is clipped to the minimap", () => {
    const bounds = { x: 0, y: 0, width: 1000, height: 500 };
    expect(minimapViewFrame(bounds, { x: -200, y: 100, width: 600, height: 900 })).toEqual({
      x: 0,
      y: 100,
      width: 400,
      height: 400,
    });
    expect(minimapViewFrame(bounds, { x: 2000, y: 0, width: 100, height: 100 })).toEqual({
      x: 2000,
      y: 0,
      width: 0,
      height: 100,
    });
  });
});
