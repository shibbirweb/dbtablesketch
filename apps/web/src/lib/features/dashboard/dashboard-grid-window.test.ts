import { describe, expect, test } from "vitest";

import {
  cardRowOffsets,
  cardRows,
  columnsFor,
  dashboardCardGap,
  dashboardDrawnWhole,
  dashboardGridWindow,
  estimatedRowHeight,
} from "./dashboard-grid-window.ts";

const rowHeight = 300;
const stride = rowHeight + dashboardCardGap;

describe("the dashboard's grid window", () => {
  test("DM-01.8 the columns follow the grid's breakpoints", () => {
    expect(columnsFor(375)).toBe(1);
    expect(columnsFor(639)).toBe(1);
    expect(columnsFor(640)).toBe(2);
    expect(columnsFor(1023)).toBe(2);
    expect(columnsFor(1024)).toBe(3);
    expect(columnsFor(1600)).toBe(3);
  });

  test("DM-01.8 the shown diagrams are cut into rows of the grid's columns", () => {
    const diagramNames = ["a", "b", "c", "d", "e", "f", "g"];
    expect(cardRows(diagramNames, 3)).toEqual([["a", "b", "c"], ["d", "e", "f"], ["g"]]);
    expect(cardRows(diagramNames, 1)).toHaveLength(7);
    expect(cardRows([], 3)).toEqual([]);
  });

  test("DM-01.8 a row's estimate grows with the card's width", () => {
    const threeColumns = estimatedRowHeight(976, 3);
    const oneColumn = estimatedRowHeight(343, 1);
    expect(threeColumns).toBeGreaterThan(250);
    expect(threeColumns).toBeLessThan(320);
    expect(oneColumn).toBeGreaterThan(250);
    expect(estimatedRowHeight(976, 1)).toBeGreaterThan(threeColumns);
  });

  test("DM-01.8 with 500 diagrams fewer than 60 cards are drawn at any scroll position", () => {
    const columns = 3;
    const rows = cardRows(
      Array.from({ length: 500 }, (_unused, position) => position),
      columns,
    );
    const offsets = cardRowOffsets(rows.length, () => rowHeight);
    const total = offsets.at(-1)!;
    for (let viewTop = 0; viewTop < total; viewTop += 997) {
      const window = dashboardGridWindow({ offsets, cardCount: 500, viewTop, viewHeight: 800 });
      const drawnCards = rows
        .slice(window.startRow, window.endRow)
        .reduce((count, row) => count + row.length, 0);
      expect(drawnCards).toBeLessThan(60);
      expect(drawnCards).toBeGreaterThan(0);
      // The padding and the drawn rows add up to the whole grid, so the scroll length stays.
      const drawnHeight = offsets[window.endRow]! - offsets[window.startRow]! - dashboardCardGap;
      expect(window.spaceAbove + drawnHeight + window.spaceBelow).toBe(total - dashboardCardGap);
    }
  });

  test("DM-01.8 the rows in view and one more on each side are drawn", () => {
    const offsets = cardRowOffsets(100, () => rowHeight);
    // At the top: the rows in view (0 to 2 for 800 pixels) and the next one.
    expect(
      dashboardGridWindow({ offsets, cardCount: 300, viewTop: 0, viewHeight: 800 }),
    ).toMatchObject({ startRow: 0, endRow: 4, spaceAbove: 0 });
    // Row 10 at the view's top: rows 10 to 12 in view, 9 and 13 around them.
    const middle = dashboardGridWindow({
      offsets,
      cardCount: 300,
      viewTop: 10 * stride,
      viewHeight: 800,
    });
    expect(middle).toMatchObject({ startRow: 9, endRow: 14, spaceAbove: 9 * stride });
    expect(middle.spaceBelow).toBe(offsets[100]! - offsets[14]!);
    // At the end the last row is drawn and nothing is left below it.
    const end = dashboardGridWindow({
      offsets,
      cardCount: 300,
      viewTop: offsets[100]! - 800,
      viewHeight: 800,
    });
    expect(end.endRow).toBe(100);
    expect(end.spaceBelow).toBe(0);
  });

  test("DM-01.8 measured rows move the rows below them", () => {
    const measured = new Map([[1, 420]]);
    const offsets = cardRowOffsets(50, (rowIndex) => measured.get(rowIndex) ?? rowHeight);
    expect(offsets[2]).toBe(stride + 420 + dashboardCardGap);
    const window = dashboardGridWindow({
      offsets,
      cardCount: 150,
      viewTop: offsets[5]!,
      viewHeight: 800,
    });
    expect(window.startRow).toBe(4);
    expect(window.spaceAbove).toBe(offsets[4]);
  });

  test("DM-01.8 a short list draws every card with no padding, as before", () => {
    const offsets = cardRowOffsets(1, () => rowHeight);
    expect(dashboardGridWindow({ offsets, cardCount: 3, viewTop: 5000, viewHeight: 800 })).toEqual({
      startRow: 0,
      endRow: 1,
      spaceAbove: 0,
      spaceBelow: 0,
    });
    const wholeRows = Math.ceil(dashboardDrawnWhole / 3);
    const wholeOffsets = cardRowOffsets(wholeRows, () => rowHeight);
    expect(
      dashboardGridWindow({
        offsets: wholeOffsets,
        cardCount: dashboardDrawnWhole,
        viewTop: 0,
        viewHeight: 800,
      }),
    ).toEqual({ startRow: 0, endRow: wholeRows, spaceAbove: 0, spaceBelow: 0 });
  });
});
