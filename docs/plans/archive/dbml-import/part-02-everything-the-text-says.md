# Part 2: Everything the text says

## Goal

A DBML text's tables, relationships, enums, indexes, checks, groups, notes and records are imported and laid out, and the log says what was left out (IM-09.1 to IM-09.6).

## Read first

1. This plan's README and part 1's Handoff.
2. IM-09 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The decisions D15 to D26 of `docs/plans/archive/dbml-parser/README.md`.
4. The files the Code section names.

## Known facts

- `MappedText` has the schema, the project's name, note and `database_type`, and the mapping's problems; `diagnose` gives errors and notices with places in UTF-16 units, `line_and_column` their line.
- `ParsedImport` wants the layout, warnings with lines, skipped statements with lines and `outside_foreign_keys` (IM-13). `rails_parse.rs` and `sql/schema_builder.rs` show the layout an import starts with; `import.apply` lays the block out and places it (CV-06).
- The reader leaves a `Ref` to a table the text does not have out of the schema and gives a diagnostic; IM-13.1 wants it as an outside foreign key.
- `TablePartial`, `DiagramView` and `Dependency` are read as blocks nobody knows, kept in the tree.
- Part 1 left the whole mapped schema in `ParsedImport` already, with every diagnostic as a warning with its line (`warnings_from`); `skipped` and `outside_foreign_keys` are empty, and groups and notes have no layout. The dialect is the chosen one, the diagram's, or MySQL; `database_type` is not used yet.
- `import/import_layout.rs` is the start layout the SQL import and this one share: a change to it must leave the SQL import's results as they are.
- Room left in CI's sizes: `dbml.wasm` 8,474 bytes, `core.wasm` 2,548. Put new code behind the `dbml-import` feature. If `dbml.wasm` does not fit, make the code smaller; if that is not enough, end the part as blocked with the sizes and leave the budget as it is.

## Code

Files: `crates/dbtablesketch-core/src/import/dbml_importer.rs` and what it splits into; `dbml/mapping/` only for the foreign keys of point 3; new fixtures `packages/core-protocol/fixtures/dbml-import/` with a README; `import-links/cases.json`; this README.

1. **Objects** (IM-09.1, IM-09.3 to IM-09.5): take the mapped schema as it is, with table colors, group colors, notes and records. Layout: tables as the SQL import places them; a group's tables next to each other, so its frame holds no other table; sticky notes below. The core's own auto layout runs at apply, as for SQL.
2. **The dialect** by D4; a schema (`core.users`) in a dialect without schemas stays hidden as DB-09.7 says for SQL.
3. **Relationships** (IM-09.2): all forms with their kind, composite lists, names and actions. A `Ref` to a table the text lacks becomes an `outside_foreign_keys` entry with its line; if it is on neither side, the log has it as SQL's does. `<>` between two tables where one is missing cannot be one: a line in the log.
4. **The log** (IM-09.6): each block the diagram does not hold is one skipped entry with its line and its header; notices of `diagnose` are warnings with their line; the project's name and note are not applied, as for a file of ours (IM-11.4). Entries once, in the order of lines.
5. **Tests**, titles by criterion: a fixture for each form IM-09.1 to IM-09.6 names with its expected payload, written by the test and read by hand; the counts of `stats` equal those counted in the text; IM-13.1 the DBML `Ref` to `users (id)` on the canvas; every fixture through `dbml.wasm` gives what the native core gives.

## Steps

1. `git pull` on `feat/dbml-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every form the criteria name has its fixture, and the log has a line for whatever is not in the diagram.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the reader's own tests did not change but for point 3.
- Tick this part in README Status and rewrite README Handoff.
