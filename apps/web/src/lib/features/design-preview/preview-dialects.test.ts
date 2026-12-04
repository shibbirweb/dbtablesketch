// Which types the design preview's attributes row offers auto increment and unsigned for, the
// same rule as the core's type catalog (CO-08.1).
import { describe, expect, test } from "vitest";

import { isIntegerType, isNumberType } from "./preview-dialects.ts";

describe("preview type attributes", () => {
  test("CO-08.1 auto increment goes with integer types only, unsigned with integer, decimal and float types", () => {
    for (const typeText of ["int", "tinyint(1)", "smallint", "integer", "bigint"]) {
      expect(isIntegerType(typeText), typeText).toBe(true);
      expect(isNumberType(typeText), typeText).toBe(true);
    }
    for (const typeText of ["decimal(10,2)", "numeric", "float", "double", "real"]) {
      expect(isIntegerType(typeText), typeText).toBe(false);
      expect(isNumberType(typeText), typeText).toBe(true);
    }
    for (const typeText of ["text", "varchar(80)", "serial", "bigserial", "interval", "point"]) {
      expect(isIntegerType(typeText), typeText).toBe(false);
    }
    expect(isIntegerType("int8")).toBe(true);
    expect(isNumberType("text")).toBe(false);
  });
});
