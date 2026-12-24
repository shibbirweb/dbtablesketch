// A table's header in an exported image, from hand-built render data: its schema is before the
// name in the quieter color, and is cut before the name is (DB-09.3). The SVG is read as text.
import type { TableRender } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { printColors } from "./image-colors.ts";
import { tableSvg } from "./svg-tables.ts";

function tableNamed(name: string, schemaName: string | null): TableRender {
  return {
    kind: "table",
    id: "users",
    name,
    schema_name: schemaName,
    color: null,
    x: 0,
    y: 0,
    w: 200,
    h: 34,
    collapsed: false,
    locked: false,
    column_count: 0,
    relationship_count: 0,
    has_comment: false,
    comment: "",
    group_id: null,
    columns: [],
    indexes: [],
  };
}

const textsOf = (table: TableRender) =>
  [...tableSvg(table, printColors, true).matchAll(/<text[^>]*>([^<]*)</g)].map((match) => match[1]);

describe("a table's name in an image", () => {
  test("DB-09.3 the schema is before the name, and a table without one has its name alone", () => {
    expect(textsOf(tableNamed("users", "core"))).toEqual(["core.", "users"]);
    expect(textsOf(tableNamed("users", null))).toEqual(["users"]);
  });

  test("DB-09.3 with little room the schema is cut and the name stays whole", () => {
    const [schemaText, name] = textsOf(tableNamed("customers_orders", "a_long_schema_name"));
    expect(schemaText).toMatch(/^a_.*…$/);
    expect(name).toBe("customers_orders");
  });
});
