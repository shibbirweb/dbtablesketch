import { describe, expect, test } from "vitest";

import type { DocsDescription, DocsTable } from "./docs-description.ts";
import { createDocsSearch, listedMatches } from "./docs-search.ts";

function describedTable(
  name: string,
  columnNames: string[],
  schemaName: string | null = null,
): DocsTable {
  return {
    id: `${schemaName}.${name}`,
    schemaName,
    name,
    columns: columnNames.map((columnName) => ({
      id: `${schemaName}.${name}.${columnName}`,
      name: columnName,
    })),
  } as unknown as DocsTable;
}

function searchOf(tables: DocsTable[]) {
  const search = createDocsSearch({ tables } as unknown as DocsDescription);
  return (text: string) => {
    const { tables: foundTables, columns } = search(text);
    return {
      tables: foundTables.first.map(({ name }) => name),
      columns: columns.first.map(({ table, column }) => `${table.name}.${column.name}`),
    };
  };
}

describe("the docs' search", () => {
  const search = searchOf([
    describedTable("user_orders", ["id", "Order"]),
    describedTable("Orders", ["id", "reorder", "order_date"]),
    describedTable("order", ["customer_order", "id"]),
    describedTable("back_orders", ["ID"]),
  ]);

  test("DC-03.2 exact names come first, then those that start with the text, then the rest by name", () => {
    expect(search("order")).toEqual({
      tables: ["order", "Orders", "back_orders", "user_orders"],
      columns: ["user_orders.Order", "Orders.order_date", "order.customer_order", "Orders.reorder"],
    });
  });

  test("DC-03.2 case and the space around the text are ignored", () => {
    expect(search("  ORDERS ")).toEqual(search("orders"));
    expect(search("id").columns).toEqual([
      "user_orders.id",
      "Orders.id",
      "order.id",
      "back_orders.ID",
    ]);
  });

  test("DC-03.2 letters apart from each other are no match, and no text finds nothing", () => {
    expect(search("odr")).toEqual({ tables: [], columns: [] });
    expect(search(" ")).toEqual({ tables: [], columns: [] });
  });

  test("DC-03.1 a text with a dot finds a column by its table, and a table by its schema", () => {
    const searchInSchemas = searchOf([
      describedTable("users", ["email", "a.b"], "core"),
      describedTable("users", ["email"], "public"),
    ]);
    expect(searchInSchemas("core.users").tables).toEqual(["users"]);
    expect(searchInSchemas("core.users.em").columns).toEqual(["users.email"]);
    expect(searchInSchemas("users.email").columns).toHaveLength(2);
    expect(searchInSchemas("a.b").columns).toEqual(["users.a.b"]);
  });

  test("DC-03.1 a long answer is cut and says how many there are", () => {
    const names = Array.from({ length: listedMatches + 20 }, (_, position) => `table_${position}`);
    const answer = createDocsSearch({
      tables: names.map((name) => describedTable(name, ["id"])),
    } as unknown as DocsDescription)("table");
    expect(answer.tables.count).toBe(listedMatches + 20);
    expect(answer.tables.first).toHaveLength(listedMatches);
    expect(answer.columns.count).toBe(0);
  });
});
