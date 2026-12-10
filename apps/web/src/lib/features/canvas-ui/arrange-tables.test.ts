// Arrange several tables (SE-10.1): the pure geometry behind the inspector and the context menu.
import { describe, expect, test } from "vitest";

import { alignedPositions, distributedPositions, type TableBox } from "./arrange-tables.ts";

const users: TableBox = { id: "users", x: 0, y: 0, w: 240, h: 120 };
const orders: TableBox = { id: "orders", x: 400, y: 80, w: 200, h: 160 };
const items: TableBox = { id: "items", x: 900, y: 40, w: 160, h: 90 };

function positionsById(positions: readonly { id: string; x: number; y: number }[]) {
  return Object.fromEntries(positions.map((position) => [position.id, position]));
}

describe("arrange tables", () => {
  test("SE-10.1 alignedPositions lines up left edges, centers and right edges, keeping each y", () => {
    const tables = [users, orders, items];

    const left = positionsById(alignedPositions(tables, "left"));
    expect([left.users!.x, left.orders!.x, left.items!.x]).toEqual([0, 0, 0]);

    const center = positionsById(alignedPositions(tables, "center"));
    expect([center.users!.x, center.orders!.x, center.items!.x]).toEqual([
      Math.round(1060 / 2 - 240 / 2),
      Math.round(1060 / 2 - 200 / 2),
      Math.round(1060 / 2 - 160 / 2),
    ]);

    const right = positionsById(alignedPositions(tables, "right"));
    expect([right.users!.x, right.orders!.x, right.items!.x]).toEqual([820, 860, 900]);

    for (const alignment of ["left", "center", "right"] as const) {
      const placed = positionsById(alignedPositions(tables, alignment));
      expect([placed.users!.y, placed.orders!.y, placed.items!.y]).toEqual([0, 80, 40]);
    }
  });

  test("SE-10.1 alignedPositions lines up tops, middles and bottoms, keeping each x", () => {
    const tables = [users, orders, items];

    const top = positionsById(alignedPositions(tables, "top"));
    expect([top.users!.y, top.orders!.y, top.items!.y]).toEqual([0, 0, 0]);

    const middle = positionsById(alignedPositions(tables, "middle"));
    expect([middle.users!.y, middle.orders!.y, middle.items!.y]).toEqual([60, 40, 75]);

    const bottom = positionsById(alignedPositions(tables, "bottom"));
    expect([bottom.users!.y, bottom.orders!.y, bottom.items!.y]).toEqual([120, 80, 150]);

    for (const alignment of ["top", "middle", "bottom"] as const) {
      const placed = positionsById(alignedPositions(tables, alignment));
      expect([placed.users!.x, placed.orders!.x, placed.items!.x]).toEqual([0, 400, 900]);
    }
  });

  test("SE-10.1 distributedPositions gives three or more tables equal gaps across and down, the first and last staying", () => {
    // Input order does not matter: the tables are sorted by their start.
    const across = positionsById(distributedPositions([items, users, orders], "horizontal"));
    expect(across.users!.x).toBe(0);
    expect(across.items!.x).toBe(900);
    const firstGap = across.orders!.x - (across.users!.x + users.w);
    const secondGap = across.items!.x - (across.orders!.x + orders.w);
    expect(Math.abs(firstGap - secondGap)).toBeLessThanOrEqual(1);
    expect([across.users!.y, across.orders!.y, across.items!.y]).toEqual([0, 80, 40]);

    const stacked: TableBox[] = [
      { id: "users", x: 0, y: 0, w: 240, h: 120 },
      { id: "orders", x: 40, y: 150, w: 200, h: 160 },
      { id: "items", x: 80, y: 700, w: 160, h: 90 },
      { id: "products", x: 20, y: 300, w: 180, h: 100 },
    ];
    const down = positionsById(distributedPositions(stacked, "vertical"));
    expect(down.users!.y).toBe(0);
    expect(down.items!.y).toBe(700);
    const ordered = ["users", "orders", "products", "items"].map((id) => {
      const box = stacked.find((table) => table.id === id)!;
      return { top: down[id]!.y, bottom: down[id]!.y + box.h };
    });
    const gaps = ordered.slice(1).map((box, index) => box.top - ordered[index]!.bottom);
    for (const gap of gaps) {
      expect(Math.abs(gap - gaps[0]!)).toBeLessThanOrEqual(1);
    }
    expect(stacked.map((table) => down[table.id]!.x)).toEqual(stacked.map((table) => table.x));
  });

  test("SE-10.1 distributedPositions leaves fewer than three tables alone", () => {
    expect(distributedPositions([users, orders], "horizontal")).toEqual([]);
    expect(distributedPositions([users, orders], "vertical")).toEqual([]);
    expect(distributedPositions([users], "horizontal")).toEqual([]);
  });
});
