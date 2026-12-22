// The order of the tables by their foreign keys (EX-03.1): the shared fixtures both cores must
// match, and a large diagram.
import type { Diagram, Relationship, Table } from "@dbtablesketch/core-protocol";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import { checkExportFilesFixture } from "./export-files-fixtures";
import { tablesByDependency } from "./table-order";

/** A foreign key (or many-to-many relationship) as the fixtures write it. */
type OrderRelationship = { id: string; from: string; to: string; kind: Relationship["kind"] };

type OrderCase = { name: string; tables: string[]; relationships: OrderRelationship[] };

const emptyDiagram = JSON.parse(
  readFileSync(
    new URL(
      "../../../../../../../packages/file-format/fixtures/valid/empty.dbts.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as Diagram;

/** `posts -> users` as a many-to-one relationship named after its two tables. */
function foreignKey(from: string, to: string, id = `${from}-${to}`): OrderRelationship {
  return { id, from, to, kind: "many_to_one" };
}

function documentOf({ tables, relationships }: Omit<OrderCase, "name">): Diagram {
  return {
    ...emptyDiagram,
    schema: {
      ...emptyDiagram.schema,
      tables: tables.map((id): Table => ({
        id,
        schema_id: null,
        name: id,
        alias: null,
        comment: "",
        color: null,
        group_id: null,
        columns: [],
        indexes: [],
        checks: [],
        records: null,
      })),
      relationships: relationships.map(({ id, from, to, kind }): Relationship => ({
        id,
        name: null,
        kind,
        from: { table_id: from, column_ids: [] },
        to: { table_id: to, column_ids: [] },
        from_optional: false,
        to_optional: false,
        on_delete: null,
        on_update: null,
        color: null,
        comment: "",
      })),
    },
  };
}

function orderOf(orderCase: Omit<OrderCase, "name">) {
  const { tables, lateForeignKeys } = tablesByDependency(documentOf(orderCase));
  return {
    order: tables.map((table) => table.id),
    late_foreign_keys: lateForeignKeys.map((relationship) => relationship.id),
  };
}

type ExpectedOrder = ReturnType<typeof orderOf>;

const orderCases: (OrderCase & ExpectedOrder)[] = [
  {
    name: "no relationship keeps the document's order",
    tables: ["users", "tags", "posts"],
    relationships: [],
    order: ["users", "tags", "posts"],
    late_foreign_keys: [],
  },
  {
    name: "a chain written backwards, with a free table that keeps its place",
    tables: ["comments", "posts", "tags", "users"],
    relationships: [foreignKey("comments", "posts"), foreignKey("posts", "users")],
    order: ["tags", "users", "posts", "comments"],
    late_foreign_keys: [],
  },
  {
    name: "a table that becomes free goes before later free ones",
    tables: ["users", "posts", "tags"],
    relationships: [foreignKey("posts", "users")],
    order: ["users", "posts", "tags"],
    late_foreign_keys: [],
  },
  {
    name: "two foreign keys to one table and a one-to-one",
    tables: ["orders", "addresses", "profiles", "users"],
    relationships: [
      foreignKey("orders", "addresses", "billing"),
      foreignKey("orders", "addresses", "shipping"),
      { id: "profiles-users", from: "profiles", to: "users", kind: "one_to_one" },
    ],
    order: ["addresses", "orders", "users", "profiles"],
    late_foreign_keys: [],
  },
  {
    name: "a foreign key to its own table is never late",
    tables: ["categories", "products"],
    relationships: [foreignKey("categories", "categories"), foreignKey("products", "categories")],
    order: ["categories", "products"],
    late_foreign_keys: [],
  },
  {
    name: "many to many is no foreign key",
    tables: ["posts", "tags"],
    relationships: [{ id: "posts-tags", from: "posts", to: "tags", kind: "many_to_many" }],
    order: ["posts", "tags"],
    late_foreign_keys: [],
  },
  {
    name: "a relationship to a table that is not there is ignored",
    tables: ["posts"],
    relationships: [foreignKey("posts", "users")],
    order: ["posts"],
    late_foreign_keys: [],
  },
  {
    name: "a cycle of two",
    tables: ["departments", "employees"],
    relationships: [foreignKey("employees", "departments"), foreignKey("departments", "employees")],
    order: ["departments", "employees"],
    late_foreign_keys: ["departments-employees"],
  },
  {
    name: "a cycle of three with a table outside it that waits",
    tables: ["reports", "a", "b", "c"],
    relationships: [
      foreignKey("reports", "c"),
      foreignKey("a", "b"),
      foreignKey("b", "c"),
      foreignKey("c", "a"),
    ],
    order: ["reports", "a", "c", "b"],
    late_foreign_keys: ["reports-c", "a-b"],
  },
  {
    name: "a cycle of three with a free table after it",
    tables: ["a", "b", "c", "countries"],
    relationships: [
      foreignKey("a", "countries"),
      foreignKey("a", "b"),
      foreignKey("b", "c"),
      foreignKey("c", "a"),
    ],
    order: ["countries", "a", "c", "b"],
    late_foreign_keys: ["a-b"],
  },
  {
    name: "two cycles",
    tables: ["a", "b", "x", "y"],
    relationships: [
      foreignKey("x", "y"),
      foreignKey("a", "b"),
      foreignKey("y", "x"),
      foreignKey("b", "a"),
    ],
    order: ["a", "b", "x", "y"],
    late_foreign_keys: ["x-y", "a-b"],
  },
];

for (const { name, tables, relationships, ...expected } of orderCases) {
  test(`EX-03.1 ${name}`, () => {
    expect(orderOf({ tables, relationships })).toEqual(expected);
  });
}

test("EX-03.1 the shared table order fixtures are these cases", () => {
  checkExportFilesFixture("table-order.json", orderCases);
});

test("EX-03.1 2,000 tables in one chain, and in one cycle, take well under a second", () => {
  const tables = Array.from({ length: 2_000 }, (_, place) => `table_${place}`);
  const chain = tables.slice(1).map((table, place) => foreignKey(`table_${place}`, table));
  const cycle = [...chain, foreignKey("table_1999", "table_0")];
  const started = performance.now();
  const chainOrder = orderOf({ tables, relationships: chain });
  const cycleOrder = orderOf({ tables, relationships: cycle });
  const elapsed = performance.now() - started;
  expect(chainOrder).toEqual({ order: tables.toReversed(), late_foreign_keys: [] });
  expect(cycleOrder).toEqual({
    order: ["table_0", ...tables.slice(1).toReversed()],
    late_foreign_keys: ["table_0-table_1"],
  });
  expect(elapsed).toBeLessThan(500);
});
