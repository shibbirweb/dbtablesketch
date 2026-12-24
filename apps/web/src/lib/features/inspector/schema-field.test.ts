// Which schema the Schema field shows for the selected tables (DB-09.1).
import { describe, expect, test } from "vitest";

import { chosenSchemaOf } from "./schema-field.ts";

const schemas = [
  { id: "s-core", name: "core", tableCount: 2 },
  { id: "s-sales", name: "sales", tableCount: 0 },
];

describe("chosenSchemaOf", () => {
  test("DB-09.1 tables of one schema choose it, tables outside every schema the default one", () => {
    expect(chosenSchemaOf(["core", "core"], schemas)).toEqual({ kind: "schema", id: "s-core" });
    expect(chosenSchemaOf([null], schemas)).toEqual({ kind: "default" });
  });

  test("DB-09.1 tables of different schemas choose none", () => {
    expect(chosenSchemaOf(["core", null], schemas)).toEqual({ kind: "several" });
    expect(chosenSchemaOf(["core", "sales"], schemas)).toEqual({ kind: "several" });
  });

  test("DB-09.2 a name the list does not have yet answers nothing, so the field keeps its choice", () => {
    expect(chosenSchemaOf(["accounts"], schemas)).toBeUndefined();
  });
});
