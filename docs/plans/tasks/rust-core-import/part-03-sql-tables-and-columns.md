# Part 3: SQL tables and columns

## Goal

The SQL reader turns parsed statements into the import payload's tables, columns, types, defaults and identity as the TypeScript importer does, with its warnings and `skipped` entries per statement.

## Read first

1. This plan's README (Rules, Decisions D4, D6, D7, Handoff).
2. `apps/web/src/lib/core/ts-core/import/sql/statement-kinds.ts` (every kind's `matches`, and `read` for CREATE TABLE, table options, CREATE TYPE AS ENUM, CREATE SCHEMA, COMMENT ON, DROP TABLE, session setup, CREATE VIEW, other; `statementSummary`).
3. `apps/web/src/lib/core/ts-core/import/sql/column-definition.ts` (all of it except `readReferences` and `readReferentialActions`, which part 4 ports).
4. `apps/web/src/lib/core/ts-core/import/sql/sql-schema-builder.ts` (all of it except `addIndex`, `resolveForeignKeys` and `relationshipFor`, part 4's).
5. `apps/web/src/lib/core/ts-core/import/sql/sql-importer.ts` (the statement loop and the failed-statement wording) and `token-reader.ts` (`readQualifiedName`, `textOf`).
6. `crates/dbtablesketch-core/src/import/sql/mod.rs` and `statement_splitter.rs` (`SqlStatement`, `ParsedStatement`, `SqlParse`), and the model types in `crates/dbtablesketch-core/src/model/` the payload is built from.

## Known facts

1. Ids are `sql-import-<n>` from one counter (`makeId`), so the order of `make_id` calls is part of the payload: schemas are made on first use inside `key()` and `schemaIdFor`, before the table's own id. Part 4 adds index ids made while a CREATE TABLE is read, so this part's comparison drops ids (below); part 4 compares them.
2. A statement's kind is chosen from its tokens (the TypeScript `matches` on the first words), not from sqlparser's result, so session setup stays quiet and views and other statements are listed as skipped even when sqlparser cannot parse them (`ALTER ... OWNER TO`, MySQL routines, `CREATE DATABASE ... /*!40100 ... */`). Only a kind that reads (CREATE TABLE, CREATE TYPE AS ENUM, COMMENT ON, and part 4's CREATE INDEX and ALTER TABLE) needs the AST; when sqlparser failed on one, it is a warning `This statement could not be read (<reason>)` on the statement's line plus a `skipped` entry, as the TypeScript `catch` does (CR-03.6). The reason text may differ from TypeScript's.
3. Kinds stay in the TypeScript order (CREATE TABLE, CREATE INDEX, ALTER TABLE, CREATE TYPE AS ENUM, CREATE SCHEMA, COMMENT ON, DROP TABLE, session setup, CREATE VIEW, other), as a registry of types (AGENTS.md: never a growing `match`). This part reads every kind except CREATE INDEX and ALTER TABLE: until part 4 those two match and do nothing.
4. Warning lines are the line of the part they name, not always the statement's: column warnings use the column's line (rds-mysql warns on lines 48 and 87, `ON UPDATE CURRENT_TIMESTAMP is not kept`). sqlparser identifiers carry spans; token spans are in the whole input's lines (part 2).
5. `statementSummary` and computed-column warnings take text as written in the source (`textOf`: first token's start to last token's end), so the reader needs the source text and a line-start table to turn `(line, column)` spans into offsets. sqlparser columns count characters, from 1.
6. Spike #306: sqlparser 0.64.0 fails on Pagila's `CREATE TABLE public.film` (a PostgreSQL 18 virtual generated column, `GENERATED ALWAYS AS (...)` without `STORED`), which loses the table, 15 columns and 5 foreign keys, and TypeScript reads it (warning on line 456: `Column length_hours is computed from (...); it is imported as a plain column`). CR-03.5 needs it, so this part makes it parse (a token pre-pass like `identity_pre_pass.rs` that adds `STORED`, or another way) and records how as a Decision.
7. TypeScript results on the 13 fixtures (warnings, skipped): shop-mysql 0, 4; shop-postgresql 0, 4; planetscale 0, 0; rds-mysql 2, 4; neon 0, 0; rds-postgresql 0, 1; supabase 1 (a foreign key, part 4), 4; sakila 15 (`ON UPDATE CURRENT_TIMESTAMP`), 23; chinook-mysql 0, 0; mediawiki 0, 0; pagila 1 (above), 36; chinook-postgresql 0, 0; adventureworks 0, 99. Whole payloads are about 1.1 MB together, pretty-printed.
8. Call the TypeScript importer from Bun as `sqlImporter.parse({ text, bytes: new Uint8Array(), dialect: null, diagramDialect: null }, { reportWhenDue: async () => {} })`.

## Code

Files: new in `crates/dbtablesketch-core/src/import/sql/`: `schema_builder.rs`, `statement_kinds.rs`, `column_definition.rs`, `source_text.rs`, a pre-pass file for fact 6; changed `mod.rs` and `tests.rs`; `crates/dbtablesketch-core/tests/sql_import_payloads.rs`; `packages/core-protocol/fixtures/sql-import/` (one `<fixture>.json` per fixture and a `README.md`); `apps/web/src/lib/core/ts-core/import/sql/import-payloads-fixture.test.ts`; this plan's README.

1. `source_text.rs`: `SourceText { text, line_starts }` with `offset_of(Location) -> usize`, `text_between(first: &TokenWithSpan, last: &TokenWithSpan) -> &str` and `statement_summary(tokens) -> String` (the TypeScript rule: drop `/*M?!digits` and `*/`, collapse whitespace, 100 characters with `...`, counted as TypeScript counts length: UTF-16 code units).
2. `schema_builder.rs`: `SqlSchemaBuilder` with `make_id`, `warn`, `skip`, `schema_id_for`, `add_schema`, `add_enum`, `add_table` (the "defined again" warning), `drop_table`, `find_table`, `require_table`, `skip_view`, `is_skipped_view`, `build(dialect)` with enum type resolution and `import_layout` (same gap and table height as TypeScript: use the core's existing geometry and defaults). Leave `foreign_keys` on `ImportedTable` and hooks for part 4's `add_index` and foreign key resolution.
3. `statement_kinds.rs`: `trait StatementKind { fn matches(&self, tokens: &[TokenWithSpan]) -> bool; fn read(&self, statement: &ParsedStatement, context: &mut ReadContext) }` and `STATEMENT_KINDS` in the TypeScript order; `CreatesObject` helper as `createsObject`. Reading kinds match on `Statement` variants (`CreateTable`, `CreateType`, `Comment`, `CreateSchema`, `Drop`); a variant the kind does not expect is skipped as TypeScript would.
4. `column_definition.rs`: from `ColumnDef` (and its `ColumnOptionDef`s): type with aliases, serial types, enum names (`WrittenColumnType`), length, precision and scale, arrays, `UNSIGNED`; `NOT NULL`, `NULL`, `DEFAULT` (`defaultFrom` and `literalDefault`: literal, expression, `countsUp` for `nextval(...)`), `PRIMARY KEY` and `UNIQUE` flags, `AUTO_INCREMENT`, identity, `COMMENT`, `COLLATE` and character sets, `CHECK` as TypeScript does, generated and computed columns, `ON UPDATE` with its warning. Column-level `REFERENCES` is part 4's: keep the option, do nothing yet.
5. `SqlParse` at its end: run every `ParsedStatement` through the kinds into the builder, then `Finished` with `builder.build(dialect)`, the warnings and skipped (`parse_import.rs` already sorts them by line).
6. Payload fixture: `packages/core-protocol/fixtures/sql-import/<fixture path with / as ->.json` holding `{ dialect, payload, warnings, skipped }` exactly as the TypeScript importer returns them, `JSON.stringify(value, null, 1)` plus a newline. `import-payloads-fixture.test.ts` checks each file equals the TypeScript result, and rewrites them when `WRITE_SQL_IMPORT_FIXTURES=1` is set (documented in the README). `tests/sql_import_payloads.rs` (behind `import`) imports each fixture with the Rust core and compares, for this part, a projection with every `id`, `schema_id` and `group_id` replaced by the referenced name, `indexes` and `relationships` left out, and warnings and skipped compared by line and text except failed-statement reasons and the entries CREATE INDEX, ALTER TABLE and foreign keys make (left out on both sides by the statement kind or message). Part 4 widens it to the whole payload. Any difference is a reader bug: fix the reader, never the fixture.
7. Unit tests next to the code for what the fixtures do not cover (each column option, a type alias, a computed column, `DROP TABLE`, a redefined table, a statement sqlparser cannot parse becoming a warning and a skipped entry, named `CR-03.6`).

## Steps

1. `git pull` on `feat/rust-core-import`.
2. Follow the Code section; run `cargo test -p dbtablesketch-core --locked` after each file.
3. Local checks as in the README rules, plus the new Vitest file in `apps/web` (`bunx --bun vitest run src/lib/core/ts-core/import/sql/import-payloads-fixture.test.ts`). Do not report `import:sql` yet unless the SQL DDL conformance check passes (D6); if it does, follow the Handoff's note for part 4 now.
4. Commit (`feat:[#252] ...` for the crate, `test:[#252] ...` for the fixtures and tests) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the Rust reader gives the TypeScript tables and columns (the projection above) with the same warnings and skipped entries (except part 4's kinds) on all 13 fixtures, Pagila's `film` included, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` adds only the files above, `crates/` and this plan folder.
- `passing-checks.txt` lost nothing; `cargo clean` ran after the last cargo command.
- Tick this part in README Status and rewrite README Handoff (what part 4 hooks into: `add_index`, foreign keys on `ImportedTable`, the CREATE INDEX and ALTER TABLE kinds, the projection to widen, and which fixture differences are left for keys and indexes).
