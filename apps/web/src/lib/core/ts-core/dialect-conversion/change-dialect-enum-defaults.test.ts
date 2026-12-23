// `dialect.change` from PostgreSQL takes the cast to a named enum off a default when the enum
// becomes values or a check (DB-14.1). The Rust core has the same cases
// (crates/dbtablesketch-core/src/dialect_conversion/enum_defaults_tests.rs).
import type { ColumnType, Dialect } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import {
  changeDialect,
  diagramWithTypes,
  documentOf,
  openCore,
  reportedTypes,
  usersColumns,
} from "./dialect-change-session";

const expression = (value: string) => ({ kind: "expression" as const, value });
const enumOf = (arrayDims: number): ColumnType => ({ enum_id: "e-status", array_dims: arrayDims });

/** A PostgreSQL diagram with `core.order_status` and a column of it for each default. */
function shopWithDefaults(defaults: string[], arrayDims = 0) {
  const diagram = diagramWithTypes(
    "postgresql",
    defaults.map(() => enumOf(arrayDims)),
  );
  diagram.schema.schemas = [{ id: "s-core", name: "core", comment: "" }];
  diagram.schema.enums = [
    {
      id: "e-status",
      schema_id: "s-core",
      name: "order_status",
      values: [
        { name: "pending", comment: "" },
        { name: "it's paid", comment: "" },
      ],
      comment: "",
    },
  ];
  usersColumns(diagram).forEach((column, position) => {
    column.default = expression(defaults[position]!);
  });
  return diagram;
}

/** Each other dialect with an enum column's type after the switch and whether that is listed. */
const otherDialects: [dialect: Dialect, newType: string, isListed: boolean][] = [
  ["mysql", "enum", false],
  ["mariadb", "enum", false],
  ["sqlite", "text", true],
  ["sqlserver", "nvarchar(255)", true],
];

describe("dialect.change and the defaults that cast to an enum", () => {
  test.each(otherDialects)(
    "DB-14.1 PostgreSQL to %s makes a text with only the enum's cast a plain text",
    async (dialect, newType, isListed) => {
      const client = await openCore(
        shopWithDefaults(["'pending'::core.order_status", "'it''s paid'::order_status"]),
      );
      const before = await documentOf(client);
      const applied = await changeDialect(client, dialect);
      expect(usersColumns(await documentOf(client)).map((column) => column.default)).toEqual([
        { kind: "string", value: "pending" },
        { kind: "string", value: "it's paid" },
      ]);
      expect(reportedTypes(applied)).toEqual(
        isListed ? Array(2).fill(["order_status", newType]) : [],
      );
      const { bytes } = await client.request("export", {
        format: "sql",
        scope: "all",
        options: {},
      });
      const sql = new TextDecoder().decode(bytes);
      expect(sql).toContain("'pending'");
      expect(sql).not.toContain("::");
      await client.request("undo", {});
      expect((await documentOf(client)).schema).toEqual(before.schema);
      client.close();
    },
  );

  test.each(otherDialects)(
    "DB-14.1 PostgreSQL to %s keeps and lists a longer default that casts to the enum",
    async (dialect, newType) => {
      const longer = "lower('PENDING')::core.order_status";
      const otherType = "'pending'::billing.order_status";
      const client = await openCore(shopWithDefaults([longer, otherType]));
      const applied = await changeDialect(client, dialect);
      expect(usersColumns(await documentOf(client)).map((column) => column.default)).toEqual([
        expression(longer),
        expression(otherType),
      ]);
      expect(reportedTypes(applied)?.[0]).toEqual([
        `order_status default ${longer}`,
        `${newType} default ${longer}`,
      ]);
      client.close();
    },
  );

  test("DB-14.1 an array of enums keeps its default and is listed once with it", async () => {
    const array = "'{pending}'::core.order_status[]";
    const client = await openCore(shopWithDefaults([array], 1));
    const applied = await changeDialect(client, "sqlite");
    expect(usersColumns(await documentOf(client))[0]!.default).toEqual(expression(array));
    expect(reportedTypes(applied)).toEqual([
      [`order_status[] default ${array}`, `text default ${array}`],
    ]);
    client.close();
  });
});
