// Spike #306, part 2: what the TypeScript importer reads from the 13 SQL fixtures, counted the way
// the spike counts sqlparser-rs. Run from the repository root:
//   bun spikes/sqlparser-coverage/typescript-counts.ts
// Writes `spikes/sqlparser-coverage/results/typescript-counts.json`. It reads the app's code and
// never changes it.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import type { Column, SchemaSection, Table } from "@dbtablesketch/core-protocol";

import type { CoreJob } from "../../apps/web/src/lib/core/ts-core/core-job";
import { sqlImporter } from "../../apps/web/src/lib/core/ts-core/import/sql/sql-importer";

const fixtureFolder = join(
  import.meta.dir,
  "../../apps/web/src/lib/core/ts-core/import/sql/fixtures",
);
const resultsFile = join(import.meta.dir, "results/typescript-counts.json");

/** The same 13 fixtures, in the same order and dialect, as `FIXTURES` in `src/fixtures.rs`. */
const fixtures: { relativePath: string; dialect: "mysql" | "postgresql" }[] = [
  { relativePath: "shop-mysql.sql", dialect: "mysql" },
  { relativePath: "shop-postgresql.sql", dialect: "postgresql" },
  { relativePath: "hosted-dumps/planetscale.sql", dialect: "mysql" },
  { relativePath: "hosted-dumps/rds-mysql.sql", dialect: "mysql" },
  { relativePath: "hosted-dumps/neon.sql", dialect: "postgresql" },
  { relativePath: "hosted-dumps/rds-postgresql.sql", dialect: "postgresql" },
  { relativePath: "hosted-dumps/supabase.sql", dialect: "postgresql" },
  { relativePath: "real-dumps/sakila/mysql.sql", dialect: "mysql" },
  { relativePath: "real-dumps/chinook/mysql.sql", dialect: "mysql" },
  { relativePath: "real-dumps/mediawiki/mysql.sql", dialect: "mysql" },
  { relativePath: "real-dumps/pagila/postgresql.sql", dialect: "postgresql" },
  { relativePath: "real-dumps/chinook/postgresql.sql", dialect: "postgresql" },
  { relativePath: "real-dumps/adventureworks/postgresql.sql", dialect: "postgresql" },
];

/** A job that never reports: the importer only calls `reportWhenDue` on it. */
const silentJob = { reportWhenDue: async () => {} } as unknown as CoreJob;

interface DumpCounts {
  relative_path: string;
  dialect: string;
  tables: number;
  columns: number;
  relationships: number;
  indexes: number;
  table_comments: number;
  column_comments: number;
  /** Named enum types, the payload's `enums`. */
  enums: number;
  /** MySQL `ENUM(...)` columns, which the payload keeps as an inline column type with values. */
  enum_columns: number;
  /** Names for the differences list, lower case, written as `src/extraction.rs` writes them. */
  table_names: string[];
  column_names: string[];
  commented_table_names: string[];
  commented_column_names: string[];
  relationship_names: string[];
  index_names: string[];
}

function qualifiedTableName(schema: SchemaSection, table: Table): string {
  const schemaName = schema.schemas.find((candidate) => candidate.id === table.schema_id)?.name;
  return (schemaName ? `${schemaName}.${table.name}` : table.name).toLowerCase();
}

function columnNames(table: Table, columnIds: string[]): string {
  return columnIds
    .map((columnId) => table.columns.find((column: Column) => column.id === columnId)?.name ?? "?")
    .join(",")
    .toLowerCase();
}

function countDump(relativePath: string, dialect: "mysql" | "postgresql"): Promise<DumpCounts> {
  const text = readFileSync(join(fixtureFolder, relativePath), "utf8");
  return sqlImporter.parse({ text, dialect, diagramDialect: null }, silentJob).then((parsed) => {
    const schema = parsed.payload.schema;
    const tableById = new Map(schema.tables.map((table) => [table.id, table]));
    const columns = schema.tables.flatMap((table) => table.columns);
    return {
      relative_path: relativePath,
      dialect,
      tables: schema.tables.length,
      columns: columns.length,
      relationships: schema.relationships.length,
      indexes: schema.tables.reduce((sum, table) => sum + table.indexes.length, 0),
      table_comments: schema.tables.filter((table) => table.comment !== "").length,
      column_comments: columns.filter((column) => column.comment !== "").length,
      enums: schema.enums.length,
      enum_columns: columns.filter(
        (column) => "name" in column.type && column.type.name === "enum" && column.type.values,
      ).length,
      table_names: schema.tables.map((table) => qualifiedTableName(schema, table)).sort(),
      column_names: schema.tables
        .flatMap((table) =>
          table.columns.map(
            (column) => `${qualifiedTableName(schema, table)}.${column.name.toLowerCase()}`,
          ),
        )
        .sort(),
      commented_table_names: schema.tables
        .filter((table) => table.comment !== "")
        .map((table) => qualifiedTableName(schema, table))
        .sort(),
      commented_column_names: schema.tables
        .flatMap((table) =>
          table.columns
            .filter((column) => column.comment !== "")
            .map((column) => `${qualifiedTableName(schema, table)}.${column.name.toLowerCase()}`),
        )
        .sort(),
      relationship_names: schema.relationships
        .map((relationship) => {
          const fromTable = tableById.get(relationship.from.table_id)!;
          const toTable = tableById.get(relationship.to.table_id)!;
          return (
            `${qualifiedTableName(schema, fromTable)}(${columnNames(fromTable, relationship.from.column_ids)})` +
            ` -> ${qualifiedTableName(schema, toTable)}(${columnNames(toTable, relationship.to.column_ids)})`
          );
        })
        .sort(),
      index_names: schema.tables
        .flatMap((table) =>
          table.indexes.map((index) => {
            const parts = index.parts
              .map((part) =>
                "column_id" in part ? columnNames(table, [part.column_id]) : part.expression,
              )
              .join(",")
              .toLowerCase();
            return `${qualifiedTableName(schema, table)} ${index.kind} (${parts})`;
          }),
        )
        .sort(),
    };
  });
}

const counts: DumpCounts[] = [];
for (const fixture of fixtures) {
  counts.push(await countDump(fixture.relativePath, fixture.dialect));
}
mkdirSync(dirname(resultsFile), { recursive: true });
writeFileSync(resultsFile, `${JSON.stringify(counts, null, 2)}\n`);
for (const dump of counts) {
  console.log(
    `${dump.relative_path}: ${dump.tables} tables, ${dump.columns} columns, ` +
      `${dump.relationships} relationships, ${dump.indexes} indexes, ` +
      `${dump.table_comments} table comments, ${dump.column_comments} column comments, ` +
      `${dump.enums} enums, ${dump.enum_columns} enum columns`,
  );
}
