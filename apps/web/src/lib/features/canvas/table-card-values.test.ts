// The real canvas's card values for enum columns (CO-09.4) and the widths a fitted table counts
// (TB-11.4), as the design preview gives them.
import type { ColumnRender, TableRender } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import {
  tableContentWidth,
  tableMinimumWidthFor,
} from "#lib/features/canvas-ui/table-card/table-width.ts";

import { cardColumnOf, cardTableOf, widthTableOf } from "./table-card-values.ts";

function columnRender(overrides: Partial<ColumnRender>): ColumnRender {
  return {
    id: "column-1",
    name: "role",
    type: "int",
    primary_key: false,
    foreign_key: false,
    unique: false,
    indexed: false,
    nullable: false,
    has_comment: false,
    comment: "",
    enum_values: null,
    auto_increment: false,
    default: null,
    checks: [],
    ...overrides,
  };
}

function tableRender(columns: ColumnRender[]): TableRender {
  return {
    kind: "table",
    id: "table-1",
    name: "users",
    schema_name: null,
    color: null,
    x: 0,
    y: 0,
    w: 200,
    h: 100,
    collapsed: false,
    locked: false,
    column_count: columns.length,
    relationship_count: 0,
    has_comment: false,
    comment: "",
    group_id: null,
    columns,
    indexes: [],
  };
}

describe("enum columns on the real canvas", () => {
  test("CO-09.4 a MySQL enum shows enum('a','b') with every value and the type's name for its tooltip", () => {
    const column = cardColumnOf(
      columnRender({ type: "enum('reader','author')", enum_values: ["reader", "author"] }),
    );
    expect(column.typeText).toBe("enum('reader','author')");
    expect(column.enumValues).toEqual(["reader", "author"]);
    expect(column.enumTypeName).toBe("enum");
  });

  test("CO-09.4 a column that is not an enum has no values for a tooltip", () => {
    const column = cardColumnOf(columnRender({ type: "varchar(255)" }));
    expect(column.enumValues).toBeUndefined();
  });

  test("CO-09.4 fitting a table counts an enum's type name only, as the design preview does", () => {
    const longValues = ["reader", "author", "editor", "administrator", "moderator"];
    const enumColumn = columnRender({
      type: `enum(${longValues.map((value) => `'${value}'`).join(",")})`,
      enum_values: longValues,
    });
    const plainColumn = columnRender({ type: "enum" });
    expect(widthTableOf(tableRender([enumColumn])).columns[0]?.type).toBe("enum");
    expect(tableContentWidth(widthTableOf(tableRender([enumColumn])))).toBe(
      tableContentWidth(widthTableOf(tableRender([plainColumn]))),
    );
  });

  test("CO-09.4 fitting a table counts unsigned after a MySQL number type", () => {
    const unsignedColumn = columnRender({ name: "view_count", type: "bigint unsigned" });
    const signedColumn = columnRender({ name: "view_count", type: "bigint" });
    expect(tableContentWidth(widthTableOf(tableRender([unsignedColumn])))).toBeGreaterThan(
      tableContentWidth(widthTableOf(tableRender([signedColumn]))),
    );
  });

  test("TB-11.4 fitting a table counts the AI and = badges, so the column name is not cut", () => {
    const widthOf = (overrides: Partial<ColumnRender>) =>
      tableContentWidth(
        widthTableOf(
          tableRender([
            columnRender({
              name: "view_count_of_every_post",
              type: "bigint unsigned",
              ...overrides,
            }),
          ]),
        ),
      );
    const plainWidth = widthOf({});
    const withDefault = widthOf({ default: { kind: "number", value: 0 } });
    const withAutoIncrement = widthOf({ auto_increment: true });
    const withBoth = widthOf({ auto_increment: true, default: { kind: "number", value: 0 } });
    expect(withDefault).toBeGreaterThanOrEqual(plainWidth + 20);
    expect(withAutoIncrement).toBeGreaterThanOrEqual(plainWidth + 24);
    expect(withBoth).toBeGreaterThanOrEqual(withAutoIncrement + 20);
  });

  test("CO-07.3 an identity column has its seed and increment for the badge's tooltip, at the badge's width", () => {
    const identity = { seed: 100, increment: 5 };
    const counting = columnRender({ auto_increment: true });
    const identityColumn = columnRender({ auto_increment: true, identity });
    expect(cardColumnOf(identityColumn).identity).toEqual(identity);
    expect(cardColumnOf(counting)).not.toHaveProperty("identity");
    const widthOf = (column: ColumnRender) =>
      tableContentWidth(widthTableOf(tableRender([column])));
    expect(widthOf(identityColumn)).toBe(widthOf(counting));
  });

  test("CO-20.3 a column with checks has their expressions for its badge, and a fitted table counts the badge", () => {
    const checked = columnRender({ checks: ["price > 0", "price < 100"] });
    expect(cardColumnOf(checked).checks).toEqual(["price > 0", "price < 100"]);
    const name = "a_column_name_that_sets_the_width";
    const widthOf = (checks: string[]) =>
      tableContentWidth(widthTableOf(tableRender([columnRender({ name, checks })])));
    expect(widthOf(["price > 0"])).toBeGreaterThanOrEqual(widthOf([]) + 28);
    expect(widthOf(["price > 0", "price < 100"])).toBe(widthOf(["price > 0"]));
  });

  test("DB-09.3 a table's schema is before its name, and a fitted table counts it where the narrowest one does not", () => {
    const plain = { ...tableRender([]), name: "a_long_table_name_here" };
    const inSchema = { ...plain, schema_name: "accounts" };
    expect(cardTableOf(plain, 240).schemaName).toBeNull();
    expect(cardTableOf(inSchema, 240).schemaName).toBe("accounts");
    const widthOf = (table: typeof plain) => tableContentWidth(widthTableOf(table));
    // `accounts.` is nine characters of the canvas's 12px monospace text.
    expect(widthOf(inSchema)).toBeGreaterThanOrEqual(widthOf(plain) + 60);
    expect(tableMinimumWidthFor(widthTableOf(inSchema))).toBe(
      tableMinimumWidthFor(widthTableOf(plain)),
    );
  });
});
