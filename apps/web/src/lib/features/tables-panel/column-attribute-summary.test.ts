import { describe, expect, test } from "vitest";

import { columnAttributeSummary } from "./column-attribute-summary.ts";

describe("column attribute summary", () => {
  test("CO-04.2 the toggle's tooltip lists the default, auto increment and unsigned in that order", () => {
    expect(
      columnAttributeSummary({ defaultValue: "0", isAutoIncrement: true, isUnsigned: true }),
    ).toBe("default 0, auto increment, unsigned");
    expect(
      columnAttributeSummary({ defaultValue: "now()", isAutoIncrement: false, isUnsigned: false }),
    ).toBe("default now()");
  });

  test("CO-04.2 a column with no attributes has an empty summary, so the toggle is not lit", () => {
    expect(
      columnAttributeSummary({ defaultValue: "", isAutoIncrement: false, isUnsigned: false }),
    ).toBe("");
  });
});
