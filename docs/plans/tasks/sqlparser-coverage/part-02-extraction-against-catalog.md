# Part 2: Extraction against the catalog counts

## Goal

The spike reads tables, columns, relationships, indexes, comments and enums out of the statements sqlparser-rs parsed, counts them the way the diagram model keeps them, and compares the counts with two references: the catalog counts the TypeScript tests hold, and what the TypeScript importer reads from the same dump. `results/extraction.md` and the Extraction section of `findings.md` show where they agree and why they differ.

## Read first

- `README.md` (rules, D1 to D6) and the Handoff.
- `findings.md`, the Parse coverage section (the 8 failures that lose diagram content).
- `spikes/sqlparser-coverage/src/main.rs` lines 46 to 125 (`main`, `measure_dump`, `parse_statement`) and `src/fixtures.rs` (`Fixture`, `FIXTURES`).
- `apps/web/src/lib/core/ts-core/import/real-dumps.test.ts` lines 18 to 125 (catalog counts for the six real dumps, and the index counting rule in the comment above `realDumps`).
- `apps/web/src/lib/core/ts-core/import/hosted-dumps.test.ts` lines 16 to 100 (counts for the five hosted dumps, counted by hand).
- `apps/web/src/lib/core/ts-core/import/sql/sql-importer.ts` lines 85 to 120 (`sqlImporter.parse`) and `sql-schema-builder.ts` lines 280 to 301 (`build`: the payload's `schema` has `enums`, `tables`, `relationships`).
- `packages/core-protocol/src/model.ts` lines 48 to 140 (`Enum`, `Table`, `Column`, `Index`, `Relationship`).

## Known facts

- (2026-12-12, adviser) Index counting rule of the model (from `real-dumps.test.ts`): every index counts except a one-column primary key and a one-column unique key (that becomes the column's unique flag); a composite primary key is an index of kind primary. Indexes come from `CREATE [UNIQUE] INDEX`, table level `KEY`, `INDEX`, `UNIQUE`, `PRIMARY KEY` in `CREATE TABLE`, and `ALTER TABLE ... ADD CONSTRAINT ... PRIMARY KEY | UNIQUE`.
- (2026-12-12, adviser) Relationships come from an inline `REFERENCES` on a column, a table level `FOREIGN KEY` in `CREATE TABLE`, and `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` (how `pg_dump` writes every foreign key).
- (2026-12-12, adviser) Pagila's 70 tables are 14 plain tables, the partitioned `payment` table and its 55 partitions (`CREATE TABLE ... PARTITION OF`); part 1 found that `public.film` fails to parse (a PostgreSQL 18 virtual generated column), so Pagila should come out one table short with its columns, and the relationships pointing at `film` may be lost too. Say which.
- (2026-12-12, adviser) The two `shop-*.sql` fixtures have no catalog counts on record; for them the TypeScript importer's counts are the only reference.
- (2026-12-12, adviser) Comments are table comments and column comments: `COMMENT ON TABLE` and `COMMENT ON COLUMN` in PostgreSQL, `COMMENT '...'` on a column and `COMMENT=` on a table in MySQL. Enums are PostgreSQL `CREATE TYPE ... AS ENUM` types and MySQL `ENUM(...)` columns (the TypeScript importer turns a MySQL enum column into an enum; count both as the payload's `enums` does).

## Code

Files: `spikes/sqlparser-coverage/src/extraction.rs` (new), `src/main.rs` (call it, write the report), `spikes/sqlparser-coverage/typescript-counts.ts` (new), `results/typescript-counts.json`, `results/extraction.md`, this plan's `findings.md`.

1. `typescript-counts.ts` (run with `bun spikes/sqlparser-coverage/typescript-counts.ts` from the repository root): for each of the 13 fixtures, in the same order and with the same dialect as `FIXTURES`, call `sqlImporter.parse({ text, dialect, diagramDialect: null }, job)` with a stub job (`{ reportWhenDue: async () => {} } as unknown as CoreJob`) and count from `payload.schema`: tables, columns (sum over tables), relationships, indexes (`table.indexes` length summed), table comments (non-empty `table.comment`), column comments (non-empty `column.comment`), enums (`schema.enums` length). Write `results/typescript-counts.json`. If the importer will not load outside Vite (for example a `?raw` or `#lib` import), find the smallest way in (a relative import path, or a vitest file under the spike run with `bunx --bun vitest run --root .` from `apps/web`), and record what you did as a decision. This file reads the app's code; it never changes it.
2. `extraction.rs`: walk each dump's parsed `Statement`s in order and build, per dump, a small model: tables by qualified name (schema plus name, so `public.film` and `film` resolve as the dump means them; `pg_dump` qualifies everything), each with its columns, its primary key and unique columns, its indexes, comment; a list of relationships; a set of enum types. Pseudocode:

   ```
   for statement in parsed statements:
     CreateTable: add the table, its columns (with inline PRIMARY KEY, UNIQUE,
       REFERENCES, COMMENT options), its table constraints (PRIMARY KEY, UNIQUE,
       FOREIGN KEY, INDEX/KEY), its table comment option; PARTITION OF counts as a table
     AlterTable: AddConstraint (PRIMARY KEY, UNIQUE, FOREIGN KEY), ADD COLUMN,
       ALTER COLUMN ... ADD GENERATED (identity, no count change)
     CreateIndex: an index on its table (UNIQUE or not)
     Comment: ON TABLE or ON COLUMN, set the comment
     CreateType with an enum representation: an enum type
     anything else: ignored (views, triggers, functions, SET, sequences)
   then apply the index counting rule, and count MySQL ENUM(...) columns as enums
   ```

   Match on the 0.64.0 AST as it is (grep `~/.cargo/registry/src/*/sqlparser-0.64.0/src/ast/` for `CreateTable`, `TableConstraint`, `ColumnOption`, `AlterTableOperation`, `CommentObject`, `UserDefinedTypeRepresentation`). Record AST fields that hold something a diagram needs but are hard to reach (for example options kept as raw tokens) for part 3.
3. `results/extraction.md`, rewritten on every run: one table with a row per dump and, for tables, columns, relationships and indexes, three numbers (sqlparser, TypeScript importer, catalog or `n/a`), plus table comments, column comments and enums (sqlparser, TypeScript importer). Mark each cell where sqlparser differs from a reference. Below it, per dump with a difference, the names of the tables, relationships or indexes that differ (sqlparser minus reference and reference minus sqlparser, from the TypeScript side when the catalog has no names).
4. `findings.md`: `## Extraction (part 2)`, the table copied from the output, then each difference with its reason: a parse failure from part 1, a statement kind the extraction does not read yet, an AST shape that hides the value, a counting rule difference, or a TypeScript importer difference (where sqlparser is right and the TypeScript importer is not, say so plainly; part 3 lists it). End with one line: how many of the 13 dumps match the catalog or the TypeScript importer on all four counts.
5. Run: `cd spikes/sqlparser-coverage && cargo fmt && cargo clippy --release && cargo run --release`, `bun spikes/sqlparser-coverage/typescript-counts.ts` from the root, then `cargo clean`. Run `bun scripts/ci/no-em-dash.ts` if it takes paths, otherwise grep the changed files for the character.

## Steps

1. `git pull` on `spike/sqlparser-coverage`.
2. Follow the Code section.
3. Commit (`chore:[#306] ...` for the spike, `docs:[#306] ...` for `findings.md` and this plan), push.
4. Tick this part in Status, rewrite Handoff ("CI not checked", per the CI row), commit and push.

## Done when

- When `cargo run --release` in `spikes/sqlparser-coverage` writes `results/extraction.md` with, for each of the 13 dumps, the extracted and expected tables, columns, relationships and indexes and the comments and enums found, every difference has a reason in `findings.md`, and `cargo clean` has run.

## Review before ending

- `git diff origin/develop --stat` lists only `spikes/sqlparser-coverage/` (no `target/`) and this plan folder; nothing in `apps/` changed.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff.
