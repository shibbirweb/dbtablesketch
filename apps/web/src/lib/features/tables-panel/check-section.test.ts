import { describe, expect, test } from "vitest";

import { enteredName, expressionChange, nameChange, shownExpression } from "./check-section.ts";

const check = { id: "check-1", name: "positive_price", expression: "price > 0" };

describe("check fields", () => {
  test("CO-20.1 an entered expression changes the check, an empty or equal one keeps it", () => {
    expect(expressionChange(check, " price >= 0 ")).toEqual({ expression: "price >= 0" });
    expect(expressionChange(check, "price > 0 ")).toBeNull();
    expect(expressionChange(check, "   ")).toBeNull();
  });

  test("CO-20.1 an expression with line breaks shows on one line and is kept until it is edited", () => {
    const imported = { ...check, expression: "price > 0\n    AND price < 100" };
    expect(shownExpression(imported.expression)).toBe("price > 0 AND price < 100");
    expect(expressionChange(imported, "price > 0 AND price < 100")).toBeNull();
  });

  test("CO-20.2 an empty name means none", () => {
    expect(enteredName("  ")).toBeNull();
    expect(nameChange(check, "")).toEqual({ name: null });
    expect(nameChange(check, " positive_price ")).toBeNull();
    expect(nameChange({ ...check, name: "" }, "")).toBeNull();
    expect(nameChange({ ...check, name: null }, "is_positive")).toEqual({ name: "is_positive" });
  });
});
