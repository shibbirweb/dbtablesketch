import { describe, expect, test } from "vitest";

import { gridOffsetOnScreen } from "./canvas-geometry.ts";

describe("gridOffsetOnScreen", () => {
  test("PF-01.5 the grid starts on a whole pixel when the anchor lands between two", () => {
    // A group's region above the tables puts the anchor at -2,770; at 35% that is -969.5 px.
    expect(gridOffsetOnScreen(-2770, 0.35, 0)).toBe(-970);
    expect(gridOffsetOnScreen(-2720, 0.35, -775.25)).toBe(-1728);
  });

  test("PF-01.5 the grid keeps an offset that is already on a whole pixel", () => {
    expect(gridOffsetOnScreen(-2720, 0.35, -775)).toBe(-1728);
    expect(gridOffsetOnScreen(-1200, 1, 300)).toBe(-901);
  });

  test("PF-01.5 the grid rounds to device pixels on a high-density screen", () => {
    expect(gridOffsetOnScreen(-2770, 0.35, 0, 2)).toBe(-970.5);
    expect(gridOffsetOnScreen(-2770, 0.35, 0.3, 2)).toBe(-970);
    expect(gridOffsetOnScreen(-2770, 0.35, 0, 0)).toBe(-970);
  });
});
