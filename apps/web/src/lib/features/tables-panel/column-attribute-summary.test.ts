import { describe, expect, test } from "vitest";

import { columnAttributeSummary } from "./column-attribute-summary.ts";

describe("column attribute summary", () => {
  test("CO-04.2 the toggle's tooltip lists the default, auto increment and unsigned in that order", () => {
    expect(
      columnAttributeSummary({
        defaultValue: "0",
        isAutoIncrement: true,
        isUnsigned: true,
        checks: [],
      }),
    ).toBe("default 0, auto increment, unsigned");
    expect(
      columnAttributeSummary({
        defaultValue: "now()",
        isAutoIncrement: false,
        isUnsigned: false,
        checks: [],
      }),
    ).toBe("default now()");
  });

  test("CO-04.2 a column with no attributes has an empty summary, so the toggle is not lit", () => {
    expect(
      columnAttributeSummary({
        defaultValue: "",
        isAutoIncrement: false,
        isUnsigned: false,
        checks: [],
      }),
    ).toBe("");
  });

  test("CO-20.1 the checks come last, each with its expression, and light the toggle", () => {
    const none = { defaultValue: "", isAutoIncrement: false, isUnsigned: false };
    expect(columnAttributeSummary({ ...none, checks: ["price > 0", "price < 100"] })).toBe(
      "check price > 0, check price < 100",
    );
    expect(columnAttributeSummary({ ...none, defaultValue: "1", checks: ["price > 0"] })).toBe(
      "default 1, check price > 0",
    );
  });
});
