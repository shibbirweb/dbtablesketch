// What the docs say about a diagram (DC-01, DC-02), on the fixtures every dialect shares.
import { readFileSync } from "node:fs";

import type { Diagram, TableRender } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import { cardColumnOf } from "#lib/features/canvas/table-card-values.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import {
  describeDocs,
  describeDocsInTasks,
  findDocsTable,
  shownDocsName,
  type DocsTable,
} from "./docs-description.ts";

const packagesFolder = new URL("../../../../../../packages/", import.meta.url);

function readFixture(path: string): Diagram {
  return JSON.parse(readFileSync(new URL(path, packagesFolder), "utf8")) as Diagram;
}

const everyField = () => readFixture("file-format/fixtures/valid/every-field.dbts.json");
const onlineShop = (dialect = "postgresql") =>
  readFixture(`core-protocol/fixtures/online-shop/${dialect}.dbts.json`);

function tableNamed(tables: readonly DocsTable[], tableName: string): DocsTable {
  const table = tables.find(({ name }) => name === tableName);
  if (table === undefined) {
    throw new Error(`No table ${tableName}`);
  }
  return table;
}

const sessions: CoreSession[] = [];
afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

describe("the docs' description", () => {
  test.each(["postgresql", "mysql", "mariadb", "sqlite", "sqlserver"])(
    "DC-01.1 a %s diagram's types, keys and defaults read as on the canvas",
    async (dialect) => {
      const document = onlineShop(dialect);
      const session = new CoreSession(startCoreWorker());
      sessions.push(session);
      await session.start("test");
      await session.open(new TextEncoder().encode(JSON.stringify(document)).buffer as ArrayBuffer);
      const drawnTables = new Map(
        (await session.renderScope("all"))
          .filter((data): data is TableRender => data.kind === "table")
          .map((table) => [table.id, table]),
      );

      const { tables, counts } = describeDocs(document);
      expect(counts).toEqual({ tables: 17, columns: 79, relationships: 14 });
      expect(tables).toHaveLength(17);
      for (const table of tables) {
        const drawnColumns = drawnTables.get(table.id)!.columns;
        expect(
          table.columns.map((column) => ({
            name: column.name,
            typeText: column.typeText,
            enumValues: column.enumValues,
            isNullable: column.isNullable,
            defaultText: column.defaultText,
            isPrimaryKey: column.isPrimaryKey,
            isForeignKey: column.references.length > 0,
            isUnique: column.isUnique,
          })),
        ).toEqual(
          drawnColumns.map((column) => {
            const drawn = cardColumnOf(column);
            return {
              name: drawn.name,
              // The canvas writes `unsigned` after the type; the docs list it as an attribute.
              typeText: (drawn.enumTypeName ?? drawn.typeText).replace("\u00a0unsigned", ""),
              enumValues: drawn.enumValues ?? null,
              isNullable: drawn.isNullable,
              defaultText: drawn.defaultValue ?? null,
              isPrimaryKey: column.primary_key,
              isForeignKey: column.foreign_key,
              isUnique: column.unique,
            };
          }),
        );
      }
    },
  );

  test("DC-01.1 tables come by group in the diagram's order, those without one last", () => {
    const { sections, tables } = describeDocs(onlineShop());
    expect(sections).toHaveLength(1);
    expect(sections[0]!.schemaName).toBeNull();
    expect(sections[0]!.groups.map(({ name }) => name)).toEqual([
      "Accounts",
      "Sales",
      "Catalog",
      "Marketing",
      "Fulfillment",
      "Supply",
      null,
    ]);
    expect(sections[0]!.groups[1]!.tables.map(({ name }) => name)).toEqual([
      "orders",
      "order_items",
    ]);
    expect(tables.at(-1)!.groupName).toBeNull();
  });

  test("DC-01.1 a diagram with schemas lists its tables by schema first, the default one first", () => {
    const document = everyField();
    const [firstTable, secondTable] = document.schema.tables as [
      Diagram["schema"]["tables"][number],
      Diagram["schema"]["tables"][number],
    ];
    secondTable.schema_id = null;
    const { sections } = describeDocs(document);
    expect(sections.map(({ schemaName }) => schemaName)).toEqual(["public", "core"]);
    expect(sections[0]!.groups[0]!.tables.map(shownDocsName)).toEqual([secondTable.name]);
    expect(sections[1]!.groups[0]!.tables.map(shownDocsName)).toEqual([`core.${firstTable.name}`]);
    // A dialect without schemas shows none.
    expect(
      describeDocs({ ...document, dialect: "mysql" }).sections.map(({ schemaName }) => schemaName),
    ).toEqual([null]);
  });

  test("DC-01.2 each enum has its values in order and the columns that use it", () => {
    const { enums } = describeDocs(onlineShop());
    expect(enums.map(({ name }) => name)).toEqual([
      "fulfillment_status",
      "payment_method",
      "coupon_kind",
    ]);
    expect(enums[1]!.values).toEqual(["card", "bank_transfer", "wallet"]);
    expect(enums[2]!.values).toEqual([]);
    const columnsUsingEnums = onlineShop().schema.tables.flatMap(({ columns }) =>
      columns.filter(({ type }) => "enum_id" in type),
    );
    expect(enums.flatMap(({ usedBy }) => usedBy)).toHaveLength(columnsUsingEnums.length);
    expect(describeDocs(everyField()).enums[0]).toMatchObject({
      name: "core.order_status",
      usedBy: [{ table: { schemaName: "core", name: "orders" }, columnName: "status" }],
    });
    expect(describeDocs(onlineShop("mysql")).enums).toEqual([]);
  });

  test("DC-02 a table has its indexes, its checks and both ends of its foreign keys", () => {
    const { tables } = describeDocs(everyField());
    const customers = tableNamed(tables, "customers");
    expect(customers.indexes.map(({ parts }) => parts)).toEqual([
      ["lower(name) desc"],
      ["name(10)"],
    ]);
    expect(customers.checks).toEqual([
      expect.objectContaining({ name: "customers_name_not_blank", columnName: null }),
    ]);
    const orders = tableNamed(tables, "orders");
    expect(orders.checks).toContainEqual(expect.objectContaining({ columnName: "total" }));
    const [reference] = orders.references;
    expect(reference).toMatchObject({
      otherTable: { schemaName: "core", name: "customers" },
      columnNames: ["customer_id"],
      otherColumnNames: ["id"],
    });
    expect(customers.referencedBy).toContainEqual(
      expect.objectContaining({
        id: reference!.id,
        columnNames: ["id"],
        otherColumnNames: ["customer_id"],
      }),
    );
  });

  test("DC-02.1 attributes use the words of the column's settings", () => {
    const document = everyField();
    const orderId = document.schema.tables[1]!.columns[0]!;
    const attributesIn = (dialect: Diagram["dialect"]) =>
      tableNamed(describeDocs({ ...document, dialect }).tables, "orders").columns[0]!.attributes;
    expect(attributesIn("mysql")).toEqual(["Auto increment", "Unsigned"]);
    expect(attributesIn("mariadb")).toEqual(["Auto increment", "Unsigned"]);
    expect(attributesIn("sqlite")).toEqual(["Auto increment"]);
    expect(attributesIn("postgresql")).toEqual(["Identity (auto increment)"]);
    expect(attributesIn("sqlserver")).toEqual(["Identity (auto increment)"]);
    orderId.identity = { seed: 100, increment: 5 };
    expect(attributesIn("sqlserver")).toEqual(["Identity (from 100, step 5)"]);
  });

  test("DC-02.1 a table is found by its name and schema, the first of two with one name", () => {
    const document = everyField();
    const description = describeDocs(document);
    expect(findDocsTable(description, { schemaName: "core", name: "orders" })?.name).toBe("orders");
    expect(findDocsTable(description, { schemaName: null, name: "orders" })).toBeNull();
    expect(findDocsTable(description, { schemaName: "core", name: "Orders" })).toBeNull();

    const [firstTable, secondTable] = document.schema.tables;
    secondTable!.name = firstTable!.name;
    const found = findDocsTable(describeDocs(document), {
      schemaName: "core",
      name: firstTable!.name,
    });
    expect(found?.id).toBe(firstTable!.id);
  });

  test("DC-01.1 a table's line is the first line of its comment", () => {
    const document = onlineShop();
    document.schema.tables[0]!.comment = "\n  First line \r\nSecond line";
    const users = tableNamed(describeDocs(document).tables, "users");
    expect(users.summary).toBe("First line");
    expect(users.comment).toContain("Second line");
  });
});

test("DC-01.6 a large diagram is described in several tasks, and says the same as at once", async () => {
  const document = onlineShop();
  const [firstTable] = document.schema.tables;
  document.schema.tables.push(
    ...Array.from({ length: 600 }, (_, position) => ({
      ...firstTable!,
      id: `table-${position}`,
      name: `table_${position}`,
    })),
  );
  let taskCount = 0;
  const counting = setInterval(() => (taskCount += 1), 0);
  const description = await describeDocsInTasks(document);
  clearInterval(counting);
  expect(taskCount).toBeGreaterThan(0);
  expect(description).toEqual(describeDocs(document));
});
