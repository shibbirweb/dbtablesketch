# Part 4: Quoted PostgreSQL type names

## Goal

A quoted PostgreSQL type name is imported, shown and exported as it is written (#461), and the pull request is ready.

## Read first

1. This plan's README and part 3's Handoff.
2. `gh issue view 461`.
3. The files the Code section names.

## Known facts

- `column_definition.rs` brings every type name to lower case (`written_name.to_lowercase()`), `column-definition.ts` as well: `public."Name"` becomes `name`, which is another type on PostgreSQL. Seen in the AdventureWorks dump.
- A type in the diagram is a name with params; the catalog's names are lower case. `quote_postgresql_name` (`postgresql_names.rs`) quotes a name that needs it.
- The import's payload fixtures are shared by both cores (`fixtures/sql-import/`).

## Code

Files: `crates/dbtablesketch-core/src/import/sql/column_definition.rs`, the PostgreSQL dialect of the SQL export, the TypeScript twins, the DBML export and import where they write a type, `packages/core-protocol/fixtures/`, `CHANGELOG.md`.

1. **Import**: a quoted type name that is not the same in lower case keeps its case, with its schema; one that is, is read as before. An enum it names is still found.
2. **Export** (SQL, DBML, Laravel, Blueprint): such a name is quoted. A name the person typed in the app stays as before.
3. **Elsewhere**: the type picker, the unknown type issue and a dialect switch take the name as it is.
4. **Tests**: the dump of AdventureWorks and a fixture of its own (`"Name"`, `public."Name"`, a quoted built-in, an array of one), imported, exported, run on PostgreSQL in the `sql` job, and imported again the same.
5. **CHANGELOG**: lines for users for the whole task: Laravel and Blueprint for SQL Server under Added, #461 and what the server showed under Fixed.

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
