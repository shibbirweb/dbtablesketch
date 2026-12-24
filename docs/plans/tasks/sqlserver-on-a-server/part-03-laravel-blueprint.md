# Part 3: Laravel Blueprint for SQL Server

## Goal

File > Export writes a Laravel Blueprint draft for a SQL Server diagram (EX-04.4).

## Read first

1. This plan's README and part 2's Handoff.
2. EX-04 in `docs/plans/acceptance/03-import-export.md` and the Decisions of `docs/plans/archive/laravel-blueprint/README.md`.
3. The files the Code section names.

## Known facts

- Both cores refuse a SQL Server diagram in `blueprint_exporter.rs` and its TypeScript twin.
- Every place that leaves SQL Server out is in the README's Handoff ("For part 3"). `indexMethod` answers `sql` for a spatial index, which the draft's index code does not know: it goes into the comments at the top.
- The test connection, `sqlserver-schema.ts` (the diagram from SQL Server's catalog) and `importedDiagram` are part 2's and work for the draft's run too. Blueprint's own tool writes the migrations here, so it decides what Laravel is asked: where its migration cannot run on SQL Server (an enum with a quote in a value, several cascading paths), the draft must avoid it and say so in a comment, as the other dialects' drafts do.
- `blueprint-on-databases.test.ts` builds the draft with Blueprint's own tool and migrates what it makes.

## Code

Files: `crates/dbtablesketch-core/src/export/blueprint/`, the TypeScript core's `export/blueprint/`, `packages/core-protocol/fixtures/export-files/`, `editor-written-formats.ts`, `CHANGELOG.md`.

1. **The dialect**: column types by the draft format's names, what it cannot say in the comments at the top, one line for each object.
2. **Golden files** for the online shop and the hard cases, byte for byte in both cores and from the built module.
3. **The run**: built and migrated on SQL Server.
4. **The dialog** offers it for a SQL Server diagram.

## Steps

1. `git pull` on `feat/sqlserver-on-a-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-04.4 has its golden files for every dialect.
- The draft builds and migrates on SQL Server in CI.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The other dialects' golden files did not change.
- Tick this part in README Status and rewrite README Handoff.
