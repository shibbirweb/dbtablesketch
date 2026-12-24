# SQL statement fixtures

Shared statement lines for the SQL importer (CR-03.5): both cores cut
each of the 26 SQL fixtures in
`apps/web/src/lib/core/ts-core/import/sql/fixtures/` into statements,
and must give exactly the lines in `statement-lines.json`, in order. A
statement's line is the line of its first token; empty statements are
dropped.

- TypeScript: `apps/web/src/lib/core/ts-core/import/sql/statement-lines-fixture.test.ts`
- Rust: `crates/dbtablesketch-core/tests/sql_statement_lines.rs`

Each entry is `"<fixture path>": { "dialect", "lines" }`, where the path
is relative to the fixtures folder and the dialect (`mysql`, `mariadb`,
`postgresql`, `sqlite` or `sqlserver`) picks the rules the statements are cut with (MariaDB is cut
with MySQL's).

To change a fixture, cut it with the TypeScript core's `splitStatements`
and write the statements' `line` values as `lines`; then both tests must
pass. When the Rust test fails, fix the Rust splitter, not this file.
