import { describe, expect, test } from "vitest";

import { canvasTabOrder, canvasTabRowTolerance, nextInTabOrder } from "./canvas-tab-order.ts";

describe("TH-04.2 canvas objects are ordered top to bottom, then left to right", () => {
  test("rows top to bottom, each row left to right", () => {
    const objects = [
      { id: "bottom-right", x: 400, y: 300 },
      { id: "top-right", x: 400, y: 10 },
      { id: "bottom-left", x: 0, y: 290 },
      { id: "top-left", x: 0, y: 0 },
    ];
    expect(canvasTabOrder(objects, canvasTabRowTolerance)).toEqual([
      "top-left",
      "top-right",
      "bottom-left",
      "bottom-right",
    ]);
  });

  test("a top within the tolerance of the row's first top stays in the row", () => {
    const objects = [
      { id: "first", x: 300, y: 0 },
      { id: "slightly-lower", x: 0, y: 17 },
      { id: "next-row", x: 0, y: 18 },
    ];
    expect(canvasTabOrder(objects, 17)).toEqual(["slightly-lower", "first", "next-row"]);
  });

  test("the row is measured from its first top, so a slope does not chain rows together", () => {
    const objects = [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 100, y: 15 },
      { id: "c", x: 200, y: 30 },
    ];
    expect(canvasTabOrder(objects, 17)).toEqual(["a", "b", "c"]);
    expect(canvasTabOrder([...objects].reverse(), 17)).toEqual(["a", "b", "c"]);
  });

  test("objects at the same place are ordered by id", () => {
    const objects = [
      { id: "orders", x: 0, y: 0 },
      { id: "users", x: 0, y: 0 },
      { id: "carts", x: 0, y: 0 },
    ];
    expect(canvasTabOrder(objects, canvasTabRowTolerance)).toEqual(["carts", "orders", "users"]);
  });

  test("an empty list and one object", () => {
    expect(canvasTabOrder([], canvasTabRowTolerance)).toEqual([]);
    expect(canvasTabOrder([{ id: "users", x: 5, y: 5 }], canvasTabRowTolerance)).toEqual(["users"]);
  });

  test("the next and previous id, and none past either end", () => {
    const order = ["users", "orders", "products"];
    expect(nextInTabOrder(order, "users", 1)).toBe("orders");
    expect(nextInTabOrder(order, "orders", -1)).toBe("users");
    expect(nextInTabOrder(order, "products", 1)).toBeUndefined();
    expect(nextInTabOrder(order, "users", -1)).toBeUndefined();
    expect(nextInTabOrder(order, "missing", 1)).toBeUndefined();
  });
});
