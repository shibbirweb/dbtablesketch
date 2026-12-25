// What stays the same object when the docs read a newer save (DC-01.4).
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { describeDocs, findDocsTable, type DocsDescription } from "./docs-description.ts";
import { keepUnchangedDocs } from "./keep-unchanged-docs.ts";

const shopText = readFileSync(
  new URL(
    "../../../../../../packages/core-protocol/fixtures/online-shop/postgresql.dbts.json",
    import.meta.url,
  ),
  "utf8",
);
const readShop = () => JSON.parse(shopText) as Diagram;

const tableOf = (description: DocsDescription, name: string) =>
  findDocsTable(description, { schemaName: null, name });

test("DC-01.4 a save that changes nothing the docs show keeps all of them", async () => {
  const shown = describeDocs(readShop());
  expect(await keepUnchangedDocs(null, shown)).toBe(shown);
  expect(await keepUnchangedDocs(shown, describeDocs(readShop()))).toBe(shown);
});

test("DC-01.4 only the table that changed is another object, in every list", async () => {
  const shown = describeDocs(readShop());
  const document = readShop();
  document.schema.tables.find(({ name }) => name === "orders")!.comment = "Changed";
  const newer = describeDocs(document);
  const kept = await keepUnchangedDocs(shown, newer);
  expect(kept).toEqual(newer);
  expect(tableOf(kept, "orders")!.comment).toBe("Changed");
  const changedNames = kept.tables.filter((table) => !shown.tables.includes(table));
  expect(changedNames.map(({ name }) => name)).toEqual(["orders"]);
  const listedTables = kept.sections.flatMap(({ groups }) =>
    groups.flatMap(({ tables }) => tables),
  );
  expect(listedTables.every((table, position) => table === kept.tables[position])).toBe(true);
});

test("DC-01.4 added, removed and reordered tables follow the newer save", async () => {
  const shown = describeDocs(readShop());
  const document = readShop();
  const { tables } = document.schema;
  tables.reverse();
  tables.push({ ...tables.pop()!, id: "new_table", name: "new_table" });
  document.name = "Another shop";
  const newer = describeDocs(document);
  expect(await keepUnchangedDocs(shown, newer)).toEqual(newer);
});

test("DC-01.4 a large diagram is compared in several tasks, and says the same as at once", async () => {
  const document = readShop();
  const [firstTable] = document.schema.tables;
  document.schema.tables = Array.from({ length: 1200 }, (_, position) => ({
    ...firstTable!,
    id: `table-${position}`,
    name: `table_${position}`,
  }));
  const shown = describeDocs(document);
  document.schema.tables[1100]!.comment = "Changed";
  const newer = describeDocs(document);
  let taskCount = 0;
  const counting = setInterval(() => (taskCount += 1), 0);
  const kept = await keepUnchangedDocs(shown, newer);
  clearInterval(counting);
  expect(taskCount).toBeGreaterThan(0);
  expect(kept).toEqual(newer);
  expect(kept.tables.filter((table) => !shown.tables.includes(table))).toHaveLength(1);
});
