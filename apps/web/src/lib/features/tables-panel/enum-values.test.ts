import { describe, expect, test } from "vitest";

import { valuesWithMove, valuesWithTyped } from "./enum-values.ts";

describe("enum values", () => {
  test("CO-09.3 typed text adds each value a comma separates, and skips repeated ones", () => {
    expect(valuesWithTyped([], " draft ")).toEqual({ values: ["draft"], repeatedValue: null });
    expect(valuesWithTyped(["draft"], "review, live ,, ")).toEqual({
      values: ["draft", "review", "live"],
      repeatedValue: null,
    });
    expect(valuesWithTyped(["draft", "live"], "live, gone, gone")).toEqual({
      values: ["draft", "live", "gone"],
      repeatedValue: "live",
    });
    expect(valuesWithTyped(["draft"], " , ")).toEqual({ values: ["draft"], repeatedValue: null });
  });

  test("CO-09.3 a value moves to a new place, and nothing moves past either end", () => {
    const values = ["reader", "author", "editor"];
    expect(valuesWithMove(values, 0, 1)).toEqual(["author", "reader", "editor"]);
    expect(valuesWithMove(values, 2, 0)).toEqual(["editor", "reader", "author"]);
    expect(valuesWithMove(values, 0, -1)).toBeNull();
    expect(valuesWithMove(values, 2, 3)).toBeNull();
    expect(valuesWithMove(values, 1, 1)).toBeNull();
    expect(values).toEqual(["reader", "author", "editor"]);
  });
});
