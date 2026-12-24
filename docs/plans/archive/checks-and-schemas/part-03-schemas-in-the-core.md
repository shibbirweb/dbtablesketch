# Part 3: Schemas in the core

## Goal

Tables of one name live in several schemas and stay apart in import, export, the rules and a change of dialect (DB-09.4 to DB-09.7).

## Read first

1. This plan's README and part 2's Handoff.
2. DB-09 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`) and Schema in `docs/plans/06-data-model.md`.
3. The files the Code section names.

## Known facts

- `schema.add`, `schema.update` and `schema.delete` exist (`operations/schema_operations.rs`); deleting one moves its tables and enums to the default schema. `duplicate_table_name` compares names within a schema by its id.
- The SQL export writes `CREATE SCHEMA` and qualified names where `has_schemas` is true, Laravel's and Blueprint's as well; the import makes schemas from qualified names. No test names a DB-09 criterion yet.
- The SQL import of #982 keeps the quotes of a type name in a schema (`sales."Name"`), and enums whose names differ only in case are two in PostgreSQL. Names of schemas compare the same way there: `"Core"` and `core` are two, while SQL Server compares them without case.
- The rules' codes, their words in the Issues panel and the design preview's own list (`preview-issues.ts`) go together, as part 2 did for checks; `check_object_ids` is the pattern for an issue's objects.
- `import/sql/column_definition.rs`, `export/laravel/` and `export/blueprint/` have their golden files with schemas already: only a fault changes them.
- On MySQL, MariaDB and SQLite the export leaves the schema out, so two tables of one name collide there.

## Code

Files: `crates/dbtablesketch-core/src/operations/schema_operations.rs`, `validation/`, `dialect_conversion/`, `search/`, the import and export where a fixture shows a fault, the TypeScript twins, the shared fixtures, `sql-on-databases.test.ts`.

1. **Names of schemas** (DB-09.2): two of one diagram never share a name, in the way each dialect compares them; a new or renamed one that would is refused with `conflict` and a sentence. A schema cannot take the default schema's name.
2. **Import** (DB-09.5): fixtures for PostgreSQL and SQL Server with `CREATE SCHEMA`, qualified and default names, the same table name in two schemas and foreign keys to each.
3. **Export** (DB-09.6): a fixture with two schemas, one table name in both, an index, a foreign key across them and a named enum, run on PostgreSQL and SQL Server in the `sql` job.
4. **A dialect without schemas** (DB-09.7): the ids stay in the file; `schema_not_exported` (a warning) names each table outside the default schema, and tables of one name in different schemas are the duplicate name error there. Back on PostgreSQL or SQL Server nothing is lost.
5. **Search** finds `core.` and `core.users` where the dialect has schemas (DB-09.3's list search asks the core).

## Steps

1. `git pull` on `feat/checks-and-schemas`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DB-09.4 to DB-09.7 have tests in both cores, and the fixture runs on PostgreSQL and SQL Server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
