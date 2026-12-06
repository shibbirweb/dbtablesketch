# Part 7b: SQL export options

## Goal

The core's SQL export honors the export dialog's SQL options, so the real editor's dialog (part 8) never shows an option that does nothing: `include_drop_statements` (DROP statements first, so the script runs again on the same database), `include_comments` (on by default; off leaves every table and column comment out) and `wrap_in_transaction` (PostgreSQL only: `BEGIN;` first, `COMMIT;` last). The exported SQL with every option on runs twice in a row on MySQL 8.4 and PostgreSQL 15 and 19 in CI (EX-02.2's job, D16).

## Read first

- `README.md` (D16).
- `docs/plans/09-core-interface.md` lines 425 to 450 (Export).
- The files the Code section names, at the lines it gives.

## Known facts

- `sqlExporter.write` reads only `include_records` (`apps/web/src/lib/core/ts-core/export/sql/sql-exporter.ts:31` to `:44`) and `writeSql(document, sql, includeRecords)` (`write-sql.ts:291`) writes the header, schemas, enum types, tables, records and foreign keys in that order (`write-sql.ts:57` to `:100`), checked 2026-12-06.
- Comments are strings, `""` when there is none (`packages/core-protocol/src/model.ts:46` to `:63`). MySQL writes column comments inline and the table comment in `tableOptions` (`mysql-dialect.ts:82`); PostgreSQL writes `COMMENT ON` after the table (`write-sql.ts:149` to `:158`).
- The Rust core has no exporter yet, so only the TypeScript core changes.

## Code

- Approach: options are read and checked in `sqlExporter.write`, passed to `writeSql` as one `SqlWriteOptions` object. Comments off is done by writing a copy of the document with every table and column comment set to `""`, so no dialect code changes for it. Drop statements and the transaction are two new `SqlDialect` members, so each dialect says how.
- Files:
  - `apps/web/src/lib/core/ts-core/export/sql/sql-dialect.ts`: add to `SqlDialect`
    - `/** Statements that drop the tables (already quoted names) so the script can run again. */ dropTables: (tableNames: string[]) => string;`
    - `/** A statement that drops a type (enum) the script creates, or null where there are none. */ dropType: (typeName: string) => string | null;`
    - `/** Whether DDL can run inside a transaction (PostgreSQL), offered as wrap_in_transaction. */ hasTransactionalDdl: boolean;`
  - `postgresql-dialect.ts`: `dropTables: (tableNames) => \`DROP TABLE IF EXISTS ${tableNames.join(", ")} CASCADE;\``, `dropType: (typeName) => \`DROP TYPE IF EXISTS ${typeName} CASCADE;\``, `hasTransactionalDdl: true`.
  - `mysql-dialect.ts`: `dropTables: (tableNames) => ["SET FOREIGN_KEY_CHECKS = 0;", \`DROP TABLE IF EXISTS ${tableNames.join(", ")};\`, "SET FOREIGN_KEY_CHECKS = 1;"].join("\n")`, `dropType: () => null`, `hasTransactionalDdl: false`.
  - `write-sql.ts`: `export type SqlWriteOptions = { includeRecords: boolean; includeDropStatements: boolean; includeComments: boolean; wrapInTransaction: boolean };` `writeSql(document, sql, options: SqlWriteOptions)`; `SqlWriter.write(options)`; a function `withoutComments(document: Diagram): Diagram` (a `structuredClone` with `comment: ""` on every table and column). Update the file's top comment for the new order.
  - `sql-exporter.ts`: read the four options with a helper `booleanOption(options: Record<string, unknown>, name: string, fallback: boolean): boolean` that throws `CoreFailure("invalid_request", \`${name} must be true or false\`)` like `include_records` does now; `wrap_in_transaction: true` on a dialect without transactional DDL throws `CoreFailure("invalid_request", \`${dialectName} cannot run DDL inside a transaction\`)` (the dialect's display name from the existing error message's wording at `:22`).
  - `apps/web/src/lib/core/ts-core/export/export.test.ts`: the unit tests below.
  - `apps/web/src/lib/core/ts-core/export/sql-on-databases.test.ts`: one more test per fixture, below.
  - `docs/plans/09-core-interface.md`, Export: the three options with their defaults, next to `include_records` (`:441`).
- Order of the script (`SqlWriter.write`): header comment; `BEGIN;` when wrapping; when dropping, `sql.dropTables(every table's qualified name, in reverse document order)` then, where `dropType` is not null, one `dropType` per named enum and per inline enum type (the names `enumTypeName` and `inlineEnumTypeName` give); schemas; enum types; tables; records; foreign keys; `COMMIT;` when wrapping. Schemas are never dropped.
- Names: unit tests `EX-01.1 SQL export writes DROP statements first when asked`, `EX-01.1 SQL export leaves comments out when asked`, `EX-01.1 PostgreSQL SQL export wraps the script in a transaction when asked`, `EX-01.1 MySQL SQL export refuses a transaction`, `SQL export options must be true or false`; database test `EX-02.2 the exported SQL of ${fixture.slug} with every option runs twice on ${databaseName}`.
- Pattern to copy: the `include_records` check (`sql-exporter.ts:33` to `:36`) and its tests (`export.test.ts`, `grep -n include_records`); the database test (`sql-on-databases.test.ts:75` to `:92`).

```ts
// sql-on-databases.test.ts, inside the same loop, after the existing test
test.skipIf(!databaseContainer)(
  `EX-02.2 the exported SQL of ${fixture.slug} with every option runs twice on ${databaseName}`,
  async () => {
    // open as the existing test does; options:
    //   { include_drop_statements: true, include_comments: true, wrap_in_transaction: fixture.dialect === "postgresql" }
    // run `exportedSql + "\n" + exportedSql` in one fresh database (scriptInFreshDatabase), exit code 0
  },
  60_000,
);
```

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add the dialect members, the options and the order as the Code section says.
3. Unit tests; `cd apps/web && bunx --bun vitest run src/lib/core` and `bun run check`.
4. Update `09-core-interface.md`. No CHANGELOG line (part 8 adds the one for export on the editor).
5. Commit (`feat:[#135] ...`) with Status and Handoff, push, wait for CI; the three `sql (...)` jobs must pass the new test.

## Done when

- The new unit tests and the twice-run database test pass in CI on all three `sql (...)` jobs; every other check passes.

## Review before ending

- With no options the exported SQL is byte for byte what it was before this part (the existing export tests pass unchanged).
- Tick this part in README Status and rewrite README Handoff.
