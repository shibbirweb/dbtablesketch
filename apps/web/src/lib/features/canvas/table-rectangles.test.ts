import { describe, expect, test } from "vitest";

import { tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";

import {
  type RectangleTable,
  type ScreenView,
  lineEnds,
  nameOnlyRectangle,
  screenRectangle,
  tableAtPoint,
  tablesInView,
} from "./table-rectangles.ts";

const view: ScreenView = { x: 100, y: 50, zoom: 0.1, width: 800, height: 600 };

function table(id: string, x: number, y: number, w = 200, h = 100): RectangleTable {
  return { id, x, y, w, h, color: "#2563eb" };
}

describe("table rectangles", () => {
  test("PF-01.6 only tables that meet the view are drawn", () => {
    // At 10% with the view at (100, 50), the view shows the diagram from (-1000, -500) to
    // (7000, 5500).
    const tables = [
      table("inside", 0, 0),
      table("touching-left", -1150, 0),
      table("left", -1300, 0),
      table("right", 7000, 0),
      table("above", 0, -700),
      table("below", 0, 5600),
      table("touching-bottom", 3000, 5450),
    ];
    expect(tablesInView(tables, view).map((visibleTable) => visibleTable.id)).toEqual([
      "inside",
      "touching-left",
      "touching-bottom",
    ]);
  });

  test("PF-01.6 a rectangle is placed and sized by the zoom and at least 1 px", () => {
    expect(screenRectangle(table("orders", 400, 300, 240, 120), view)).toEqual({
      x: 140,
      y: 80,
      width: 24,
      height: 12,
    });
    expect(screenRectangle(table("tiny", 0, 0, 4, 2), view)).toEqual({
      x: 100,
      y: 50,
      width: 1,
      height: 1,
    });
  });

  test("PF-01.6 a point finds the topmost table under it", () => {
    const tables = [table("below", 0, 0), table("above", 100, 50), table("apart", 2000, 2000)];
    // Both "below" and "above" cover (115, 60); "above" is drawn last, so it is on top.
    expect(tableAtPoint(tables, view, 115, 60)).toBe("above");
    expect(tableAtPoint(tables, view, 102, 52)).toBe("below");
    expect(tableAtPoint(tables, view, 305, 255)).toBe("apart");
    expect(tableAtPoint(tables, view, 500, 500)).toBeNull();
  });

  test("PF-01.6 a line runs between the two table centres and is left out when a table is unknown", () => {
    const tablesById = new Map(
      [table("orders", 0, 0, 200, 100), table("customers", 1000, 500, 300, 200)].map(
        (knownTable) => [knownTable.id, knownTable],
      ),
    );
    expect(lineEnds({ fromTableId: "orders", toTableId: "customers" }, tablesById, view)).toEqual({
      fromX: 110,
      fromY: 55,
      toX: 215,
      toY: 110,
    });
    expect(lineEnds({ fromTableId: "orders", toTableId: "gone" }, tablesById, view)).toBeNull();
    expect(lineEnds({ fromTableId: "gone", toTableId: "orders" }, tablesById, view)).toBeNull();
  });

  test("PF-01.2 below 15% each rectangle is the table's header box, as the name-only level draws it", () => {
    const rectangle = nameOnlyRectangle({ id: "orders", x: 400, y: 300, w: 240 }, "#2563eb");
    expect(rectangle).toEqual({
      id: "orders",
      x: 400,
      y: 300,
      w: 240,
      h: tableHeaderHeight,
      color: "#2563eb",
    });
  });
});
