# Part 4: Quoted PostgreSQL type names

## Goal

A quoted PostgreSQL type name is imported, shown and exported as it is written (#461), and the pull request is ready.

## Read first

1. This plan's README and part 3's Handoff.
2. `gh issue view 461`.
3. The files the Code section names.

## Known facts

- `read_column_type` in `column_definition.rs` (and `column-definition.ts`) brings the type's name to lower case (`written_name.to_lowercase()`) whether it was quoted or not. `reader.read_name_parts()` gives the parts without their quotes, so that a part was quoted has to be asked before it is read (`quote_of`).
- With a schema that is not the default one the name keeps its case but loses its quotes (`{schema}.{written_name}`), which is as wrong on export.
- A type in the diagram is a name with params. Aliases, `serial`, enums and the type catalog go by the name in lower case.
- `quote_postgresql_name` (`postgresql_names.rs`) quotes a name that needs it. MySQL and MariaDB have no types of one's own, SQL Server's `[Name]` type names are read without case, and SQLite's are free text: this is about PostgreSQL only.
- The import's payload fixtures are shared by both cores (`fixtures/sql-import/`); AdventureWorks for PostgreSQL has `public."Name"`, `"Flag"`, `"NameStyle"`, `"Phone"`, `"AccountNumber"` and `"OrderNumber"`.

## Code

Files: `crates/dbtablesketch-core/src/import/sql/column_definition.rs`, the PostgreSQL dialect of the SQL export, the TypeScript twins, the DBML export and import where they write a type, Laravel's and Blueprint's raw types, `packages/core-protocol/fixtures/`, `CHANGELOG.md`.

1. **Import** (D11): a quoted type name that PostgreSQL would read as another one without its quotes stays quoted in the diagram, each part of `sales."Name"` for itself, `public.` left out as today. One that is the same without quotes (`"text"`, `"citext"`) is read as before. An enum it names is found by its exact name, and by the one in lower case only when it was not quoted.
2. **Export**: SQL, Laravel's `rawColumn` and Blueprint write the name as it stands. DBML writes it so that its own import and export give the same type again. A name typed in the app without quotes is written as before.
3. **Elsewhere**: the type field takes and shows it; the unknown type issue names it; the Tables list, the canvas and a dialect switch treat it as any unknown type, and a switch away from PostgreSQL falls back as for one.
4. **Tests**: a fixture of its own (`"Name"`, `public."Name"`, `sales."Name"`, `"text"`, `"Name"[]`, an enum `"Mood"` beside `mood`, a name with a quote in it), and AdventureWorks: imported, exported and imported again, every column's type the same. In the `sql` job the exported SQL of the fixture runs on PostgreSQL, with its types made first.
5. **CHANGELOG**: one line under Fixed for #461; check that this task's other lines are under Unreleased and read well one after another.

## Steps

1. `git pull` on `feat/sqlserver-on-a-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The type of every column of AdventureWorks is the same after export and import.
- The three criteria of the README are tested.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
