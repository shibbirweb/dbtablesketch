// Importing a large DBML file stays within its time budget (IM-09, PF-03.1's rule for SQL; both
// budgets in performance-budgets.json, PF-03.2). A generated file of 1 MiB is uploaded to the real
// editor's import dialog on the online shop, read and imported, timed as import-speed.spec.ts
// times SQL. The time includes the fetch of `dbml.wasm`, which only a DBML text needs. The import
// may be measured once more, on a fresh page, when it misses.
import { readFileSync, writeFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { describeMeasurement, importOnce, type ImportMeasurement } from "./import-speed-pages";

type DbmlImportBudget = { dbmlBytes: number; dbmlMilliseconds: number; attempts: number };

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { import: DbmlImportBudget }
).import;

const columnsPerTable = 30;

/** The type and settings of each generated column after `id`, in turn. */
const columnShapes = [
  "integer [default: 0]",
  "bigint",
  "varchar(120) [not null, default: 'unknown']",
  "text",
  "boolean [default: false]",
  "numeric(12, 2) [not null, default: 0]",
  "timestamptz [default: `now()`]",
  "date [note: 'The day it happened']",
  "jsonb",
  "uuid [unique]",
];

const tableName = (tableNumber: number) => `import_table_${String(tableNumber).padStart(4, "0")}`;

/**
 * A DBML file of at least `bytes`: tables `import_table_0001`, ... of 30 columns each, each with
 * an index, a note and a relationship to the table before.
 */
function generateDbml(bytes: number): { dbml: string; tableCount: number } {
  const blocks: string[] = [];
  let length = 0;
  let generatedTables = 0;
  while (length < bytes) {
    generatedTables += 1;
    const name = tableName(generatedTables);
    const lines = ["  id bigint [pk, increment]"];
    if (generatedTables > 1) {
      lines.push(`  previous_id bigint [not null, ref: > ${tableName(generatedTables - 1)}.id]`);
    }
    while (lines.length < columnsPerTable) {
      const columnNumber = String(lines.length + 1).padStart(2, "0");
      lines.push(`  column_${columnNumber} ${columnShapes[lines.length % columnShapes.length]}`);
    }
    const block = [
      `Table ${name} {`,
      ...lines,
      "",
      "  indexes {",
      `    column_03 [name: '${name}_column_03_index']`,
      "  }",
      "",
      `  Note: 'Table ${generatedTables} of the file'`,
      "}",
      "",
    ].join("\n");
    blocks.push(block);
    length += block.length + 1;
  }
  return { dbml: blocks.join("\n"), tableCount: generatedTables };
}

test(`IM-09.1 importing a 1 MB DBML file takes under ${budget.dbmlMilliseconds} ms`, async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const { dbml, tableCount: importedTableCount } = generateDbml(budget.dbmlBytes);
  const dbmlFilePath = testInfo.outputPath("large-import.dbml");
  writeFileSync(dbmlFilePath, dbml);

  const attempts: ImportMeasurement[] = [];
  for (let attempt = 0; attempt < budget.attempts; attempt++) {
    // A fresh context each attempt, so nothing from the last import is stored.
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      viewport: testInfo.project.use.viewport,
    });
    const page = await context.newPage();
    try {
      attempts.push(await importOnce(page, dbmlFilePath, importedTableCount));
    } finally {
      await context.close();
    }
    if (attempts.at(-1)!.importMilliseconds <= budget.dbmlMilliseconds) {
      break;
    }
  }
  const line = `${Buffer.byteLength(dbml)} bytes of DBML (${importedTableCount} tables) imported in ${attempts.map(describeMeasurement).join(", then ")}`;
  console.log(line);
  await testInfo.attach("import-dbml-milliseconds", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  expect(attempts.at(-1)!.importMilliseconds, line).toBeLessThanOrEqual(budget.dbmlMilliseconds);
});
