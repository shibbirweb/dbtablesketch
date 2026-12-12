# Part 3: SQL export (CR-03.7)

## Goal

The Rust core exports SQL for MySQL and PostgreSQL byte for byte as the TypeScript SQL writer and its dialects, on every file format fixture and on the import fixtures' diagrams (CR-03.7); the export checks pass natively and the pull request is ready.

## Read first

1. This plan's README (Rules, Decisions, Handoff).
2. `apps/web/src/lib/core/ts-core/export/sql/` (all of it except tests: `sql-exporter.ts`, `sql-dialect.ts`, `mysql-dialect.ts`, `postgresql-dialect.ts`, `write-sql.ts`).
3. `apps/web/src/lib/core/ts-core/index-names.ts` (`shortenedName`, `generatedIndexName`) and `crates/dbtablesketch-core/src/index_names.rs`.
4. `crates/dbtablesketch-core/src/export/` (the registry, `export_file_name`, the JSON and DBML exporters), `src/file_format/write.rs` (JavaScript number text) and `Dialect::display_name()`.
5. `crates/dbtablesketch-core/tests/export_fixtures.rs` and `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts`.
6. The checks "export json writes the document ...; sql writes DDL ..." and "a read-only diagram parses imports but refuses import.apply ..." in `packages/core-protocol/conformance/checks/import-export-checks.ts`.

## Known facts

1. The SQL exporter: options `include_records` (false), `include_drop_statements` (false), `include_comments` (true), `wrap_in_transaction` (false); a present non-boolean is `invalid_request`, `<name> must be true or false`. A dialect no SQL dialect lists is `unsupported`, `SQL export writes MySQL, MariaDB and PostgreSQL for now, not <dialect>`, details `{ dialect }`. `wrap_in_transaction` on a dialect without transactional DDL is `invalid_request`, `<Display name> cannot run DDL inside a transaction`. File name `export_file_name(name, ".sql")`, mime `application/sql`. `include_comments: false` writes from a copy with every table and column comment emptied. There is no `dialect` option: SQL export writes the diagram's own dialect (part 2's Handoff guessed `options: { dialect }`; the protocol has none).
2. `SqlDialect` is a registry of two types (MySQL lists `mysql` and `mariadb`; PostgreSQL lists `postgresql`), each implementing the TypeScript shape's fields as trait methods and constants. Never a `match` on the dialect in the writer.
3. `shortenedName(name, maximumLength)` is not in Rust yet; port it into `index_names.rs` with its TypeScript tests' cases.
4. Number defaults, record values and type parameters are written as JavaScript writes numbers (`String(number)`); reuse the file writer's rule.
5. CR-03.7 asks for every file format fixture and the import fixtures' diagrams. The import fixtures' diagrams are what `open` of each of the 13 SQL files gives (the Rust core matches TypeScript there since #681), so each SQL fixture becomes an export case that opens the `.sql` file and exports SQL in its dialect (those Rust cases need `open` of SQL, so they run only with the `import` feature: `#[cfg(feature = "import")]`, while the export code itself stays outside the feature); the file format fixtures export SQL with the default options and with every option on (MySQL refusing `wrap_in_transaction` is an error entry or left out, whichever the fixture format allows).
6. The file format fixtures are PostgreSQL (`blog`, `every-field`) and an empty MySQL diagram, so MySQL output with content comes from the 6 MySQL import fixtures; MySQL-only branches they miss (records as `INSERT`, drop statements, a long generated index name shortened) get unit tests against TypeScript output captured once with Bun into the test.
7. Once `export:sql` is listed, the two checks of Read first 6 run; both should pass.

## Code

Files: new `crates/dbtablesketch-core/src/export/sql/` (`mod.rs` with `SqlExporter`, `SqlWriteOptions` and `SQL_DIALECTS`; `sql_dialect.rs` with the `SqlDialect` trait and `SqlColumnContext`; `mysql_dialect.rs`; `postgresql_dialect.rs`; `write_sql.rs`; `tests.rs`), `src/export/mod.rs` (`EXPORTERS`: `SqlExporter` first, the TypeScript order), `src/index_names.rs` (`shortened_name`), `crates/dbtablesketch-core/tests/export_fixtures.rs`, `packages/core-protocol/fixtures/export/` (SQL entries, and one case file per SQL import fixture), `apps/web/src/lib/core/ts-core/export/export-fixtures.test.ts`, `crates/dbtablesketch-core-harness/passing-checks.txt`, this plan's README.

1. `shortened_name(name, maximum_length)` with unit tests.
2. `trait SqlDialect: Sync` with `dialects()`, `maximum_name_length()`, `quote_name`, `quote_text`, `column_type(column, context)`, `auto_increment(column) -> Option<String>`, `default_value`, `has_enum_types`, `names_primary_keys`, `has_schemas`, `comments_inline`, `inline_index(index, parts) -> Option<String>` (MySQL; PostgreSQL returns `None`), `create_index`, `writes_index_prefix_length`, `expression_part`, `table_options`, `drop_tables`, `drop_type -> Option<String>`, `has_transactional_ddl`; `MySqlDialect` and `PostgreSqlDialect` ported line by line.
3. `write_sql(document, dialect, options) -> String`: the `SqlWriter` class ported method by method, keeping statement order, blank lines and the final newline.
4. `SqlExporter` per fact 1, first in `EXPORTERS`.
5. Fixtures: SQL entries in `exportRequestsByCase` for the file format fixtures (default options, every option on), and a case per SQL import fixture that opens the `.sql` file and exports SQL (fact 5); regenerate with `WRITE_EXPORT_FIXTURES=1`; a Rust test with `// AC: CR-03.7` above `#[test]` calls `check_exports(&["sql"])` and checks the import cases. Unit tests for each fact 1 error.
6. Run the harness test; add the checks of fact 7 to `passing-checks.txt`, sorted. Only `catalog.get` and `layout.auto` checks may stay skipped.

## Steps

1. `git pull` on `feat/rust-core-export`.
2. Follow the Code section; run `cargo test -p dbtablesketch-core --locked` after each file.
3. Local checks as in the README rules, plus the export fixtures Vitest file in `apps/web`.
4. Commit (`feat:[#252] ...`, `test:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (`gh pr edit 686 --body-file ...`): what the Rust core now does (export with scope and options, JSON, DBML, SQL for MySQL and PostgreSQL, `clipboard.copy`), the decisions a reviewer should know, the criteria the tests name (CR-03.7, CR-03.8), conformance checks passing natively before (107) and after, the checks still skipped and why, and a test plan as plain bullet points (no checkboxes). No `Closes #252`. Then `gh pr ready 686`.

## Done when

- When SQL export gives the TypeScript bytes on every export fixture and import fixture diagram (CR-03.7), the export checks pass natively, the pull request is ready with its description, and every check on the head commit passes.

## Review before ending

- `passing-checks.txt` lost nothing; `// AC:` markers sit above `#[test]`; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (for the adviser's fold: which criteria the tests name, the passing check count, the checks still skipped and what each waits for).
