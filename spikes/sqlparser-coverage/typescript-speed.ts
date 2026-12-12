// Spike #306, part 3: how long the TypeScript importer's `sqlImporter.parse` takes on the
// generated 1 MiB dump and the two largest fixtures, timed the way `src/speed.rs` times
// sqlparser-rs (2 warm-up runs, then 15 timed runs, median and slowest). Run from the repository
// root:
//   bun spikes/sqlparser-coverage/typescript-speed.ts
// Writes `spikes/sqlparser-coverage/results/typescript-speed.md`. It reads the app's code and
// never changes it.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { CoreJob } from "../../apps/web/src/lib/core/ts-core/core-job";
import { sqlImporter } from "../../apps/web/src/lib/core/ts-core/import/sql/sql-importer";

const fixtureFolder = join(
  import.meta.dir,
  "../../apps/web/src/lib/core/ts-core/import/sql/fixtures",
);
const resultsFile = join(import.meta.dir, "results/typescript-speed.md");

const warmUpRuns = 2;
const timedRuns = 15;

// Copied from `generateSql` in `apps/web/tests/performance/import-speed.spec.ts` (that file runs
// Playwright's `test` calls when imported, so it cannot be imported here). Keep the two the same.
const columnsPerTable = 30;

/** The type and default of each generated column after `id`, in turn. */
const columnShapes = [
  { type: "integer", defaultValue: "0" },
  { type: "bigint", defaultValue: null },
  { type: "varchar(120)", defaultValue: "'unknown'" },
  { type: "text", defaultValue: null },
  { type: "boolean", defaultValue: "false" },
  { type: "numeric(12,2)", defaultValue: "0" },
  { type: "timestamp with time zone", defaultValue: "now()" },
  { type: "date", defaultValue: null },
  { type: "jsonb", defaultValue: null },
  { type: "uuid", defaultValue: null },
];

const tableName = (tableNumber: number) => `import_table_${String(tableNumber).padStart(4, "0")}`;

function generateSql(bytes: number): { sql: string; tableCount: number } {
  const statements: string[] = [];
  let length = 0;
  let generatedTables = 0;
  while (length < bytes) {
    generatedTables += 1;
    const name = tableName(generatedTables);
    const columnLines = ["  id bigserial PRIMARY KEY"];
    const comments: string[] = [];
    if (generatedTables > 1) {
      columnLines.push(
        `  previous_id bigint NOT NULL REFERENCES ${tableName(generatedTables - 1)} (id)`,
      );
    }
    for (
      let columnNumber = columnLines.length + 1;
      columnNumber <= columnsPerTable;
      columnNumber++
    ) {
      const shape = columnShapes[columnNumber % columnShapes.length]!;
      const columnName = `column_${String(columnNumber).padStart(2, "0")}`;
      const isRequired = columnNumber % 3 === 0;
      const defaultClause = shape.defaultValue === null ? "" : ` DEFAULT ${shape.defaultValue}`;
      columnLines.push(
        `  ${columnName} ${shape.type}${isRequired ? " NOT NULL" : ""}${defaultClause}`,
      );
      if (columnNumber % 5 === 0) {
        comments.push(
          `COMMENT ON COLUMN ${name}.${columnName} IS 'Column ${columnNumber} of table ${generatedTables}';`,
        );
      }
    }
    const tableSql = [
      `CREATE TABLE ${name} (\n${columnLines.join(",\n")}\n);`,
      `CREATE INDEX ${name}_column_03_index ON ${name} (column_03);`,
      ...comments,
      "",
    ].join("\n");
    statements.push(tableSql);
    length += tableSql.length + 1;
  }
  return { sql: statements.join("\n"), tableCount: generatedTables };
}

/** A job that never reports: the importer only calls `reportWhenDue` on it. */
const silentJob = { reportWhenDue: async () => {} } as unknown as CoreJob;

interface DumpSpeed {
  name: string;
  bytes: number;
  tables: number;
  relationships: number;
  medianMilliseconds: number;
  slowestMilliseconds: number;
}

async function measure(name: string, text: string, dialect: "postgresql"): Promise<DumpSpeed> {
  const timedMilliseconds: number[] = [];
  let tables = 0;
  let relationships = 0;
  for (let run = 0; run < warmUpRuns + timedRuns; run++) {
    const started = performance.now();
    const parsed = await sqlImporter.parse({ text, dialect, diagramDialect: null }, silentJob);
    const elapsed = performance.now() - started;
    tables = parsed.payload.schema.tables.length;
    relationships = parsed.payload.schema.relationships.length;
    if (run >= warmUpRuns) {
      timedMilliseconds.push(elapsed);
    }
  }
  timedMilliseconds.sort((first, second) => first - second);
  return {
    name,
    bytes: Buffer.byteLength(text, "utf8"),
    tables,
    relationships,
    medianMilliseconds: timedMilliseconds[Math.floor(timedMilliseconds.length / 2)]!,
    slowestMilliseconds: timedMilliseconds[timedMilliseconds.length - 1]!,
  };
}

const generated = generateSql(1024 * 1024);
const speeds: DumpSpeed[] = [];
for (const relativePath of [
  "real-dumps/pagila/postgresql.sql",
  "real-dumps/adventureworks/postgresql.sql",
]) {
  const text = readFileSync(join(fixtureFolder, relativePath), "utf8");
  const name = relativePath.includes("pagila") ? "Pagila" : "AdventureWorks";
  speeds.push(await measure(`${name} (\`${relativePath}\`)`, text, "postgresql"));
}
speeds.push(await measure("generated 1 MiB (PF-03.1 `generateSql`)", generated.sql, "postgresql"));

const lines = [
  "# TypeScript importer speed",
  "",
  `Written by \`bun spikes/sqlparser-coverage/typescript-speed.ts\` (Bun ${Bun.version}); rewritten on every run. \`sqlImporter.parse\` (split, parse, build the payload) on each dump: ${warmUpRuns} warm-up runs, then ${timedRuns} timed runs, in ms. The generated dump has ${generated.tableCount} tables.`,
  "",
  "| Dump | Bytes | Tables | Relationships | Median | Slowest |",
  "|---|---:|---:|---:|---:|---:|",
  ...speeds.map(
    (speed) =>
      `| ${speed.name} | ${speed.bytes} | ${speed.tables} | ${speed.relationships} | ${speed.medianMilliseconds.toFixed(2)} | ${speed.slowestMilliseconds.toFixed(2)} |`,
  ),
  "",
];
writeFileSync(resultsFile, lines.join("\n"));
console.log(lines.join("\n"));
