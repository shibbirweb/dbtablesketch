import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import {
  areLineEndsDrawn,
  countTablesInView,
  detailForZoom,
  fullDetailZoom,
  gridOffsetOnScreen,
  gridShiftWithinCell,
  isRectanglesDrawing,
  keysDetailZoom,
  lineEndsLeftOutFromLinesDrawn,
  rectanglesDrawingBelowZoom,
  rectanglesDrawingFromTablesInView,
} from "./canvas-geometry.ts";

describe("detailForZoom", () => {
  test("PF-01.2 CV-25.3 with Optimized view on the level is full from 50%, keys from 25% and name only below", () => {
    expect(fullDetailZoom).toBe(0.5);
    expect(keysDetailZoom).toBe(0.25);
    expect(detailForZoom(1, true)).toBe("full");
    expect(detailForZoom(0.5, true)).toBe("full");
    expect(detailForZoom(0.49, true)).toBe("keys");
    expect(detailForZoom(0.25, true)).toBe("keys");
    expect(detailForZoom(0.24, true)).toBe("compact");
    expect(detailForZoom(0.1, true)).toBe("compact");
  });

  test("CV-25.2 with Optimized view off every zoom draws full tables", () => {
    for (const zoom of [2, 1, 0.5, 0.49, 0.33, 0.25, 0.24, 0.1, 0.02]) {
      expect(detailForZoom(zoom, false)).toBe("full");
    }
  });
});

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

describe("gridShiftWithinCell", () => {
  test("PF-01.5 the grid layer moves by the grid's offset modulo one 120 px cell", () => {
    expect(gridShiftWithinCell(-970)).toBe(110);
    expect(gridShiftWithinCell(-1728)).toBe(72);
    expect(gridShiftWithinCell(-1)).toBe(119);
    expect(gridShiftWithinCell(0)).toBe(0);
    expect(gridShiftWithinCell(-120)).toBe(0);
    expect(gridShiftWithinCell(359)).toBe(119);
  });

  test("PF-01.5 the grid layer's move stays on whole device pixels", () => {
    expect(gridShiftWithinCell(-970.5, 2)).toBe(109.5);
    expect(gridShiftWithinCell(-0.8, 1.25)).toBeCloseTo(119.2, 10);
    expect(gridShiftWithinCell(-970.5, 0)).toBe(110);
    expect(gridShiftWithinCell(-0.0001, 2)).toBe(0);
  });
});

describe("the line ends switch", () => {
  test("PF-01.5 the switch reads the same number as the budgets file", () => {
    const budgets = JSON.parse(
      readFileSync(new URL("../../../../../../performance-budgets.json", import.meta.url), "utf8"),
    ) as { canvas: { lineEndsLeftOutFromLinesDrawn: number } };
    expect(budgets.canvas.lineEndsLeftOutFromLinesDrawn).toBe(lineEndsLeftOutFromLinesDrawn);
  });

  test("PF-01.5 lines keep their ends at every level, below 25% only under 500 lines built", () => {
    expect(areLineEndsDrawn("compact", 499)).toBe(true);
    expect(areLineEndsDrawn("compact", 17)).toBe(true);
    expect(areLineEndsDrawn("compact", 500)).toBe(false);
    expect(areLineEndsDrawn("compact", 5000)).toBe(false);
    expect(areLineEndsDrawn("keys", 5000)).toBe(true);
    expect(areLineEndsDrawn("full", 5000)).toBe(true);
  });
});

describe("the rectangles drawing switch", () => {
  test("PF-01.6 the switch reads the same numbers as the budgets file", () => {
    const budgets = JSON.parse(
      readFileSync(new URL("../../../../../../performance-budgets.json", import.meta.url), "utf8"),
    ) as {
      canvas: { rectanglesDrawingBelowZoom: number; rectanglesDrawingFromTablesInView: number };
    };
    expect(budgets.canvas.rectanglesDrawingBelowZoom).toBe(rectanglesDrawingBelowZoom);
    expect(budgets.canvas.rectanglesDrawingFromTablesInView).toBe(
      rectanglesDrawingFromTablesInView,
    );
  });

  test("PF-01.6 CV-25.3 with Optimized view on tables are rectangles only below 15% with 500 or more in view", () => {
    expect(isRectanglesDrawing(0.1, 500, true)).toBe(true);
    expect(isRectanglesDrawing(0.149, 5000, true)).toBe(true);
    expect(isRectanglesDrawing(0.15, 5000, true)).toBe(false);
    expect(isRectanglesDrawing(0.35, 5000, true)).toBe(false);
    expect(isRectanglesDrawing(0.1, 499, true)).toBe(false);
    expect(isRectanglesDrawing(0.1, 17, true)).toBe(false);
  });

  test("CV-25.2 with Optimized view off tables are never drawn as rectangles", () => {
    expect(isRectanglesDrawing(0.1, 500, false)).toBe(false);
    expect(isRectanglesDrawing(0.02, 5000, false)).toBe(false);
  });

  test("PF-01.6 counts the tables that meet the view, partly shown ones too", () => {
    const tables = [
      { x: 0, y: 0, w: 100, h: 50 },
      { x: 950, y: 450, w: 100, h: 100 },
      { x: 1001, y: 0, w: 100, h: 50 },
      { x: -200, y: -200, w: 100, h: 100 },
    ];
    // At 10%, offset by 0, a 100 by 50 px view shows diagram units 0 to 1,000 by 0 to 500.
    const view = { x: 0, y: 0, zoom: 0.1, width: 100, height: 50 };
    expect(countTablesInView(tables, view)).toBe(2);
    // Panned 10 px right on screen: units -100 to 900 across, so the first and the fourth.
    expect(countTablesInView(tables, { ...view, x: 10, y: 10 })).toBe(2);
    expect(countTablesInView(tables, { ...view, x: 30, y: 30 })).toBe(2);
    expect(countTablesInView(tables, { ...view, width: 0 })).toBe(0);
  });
});
