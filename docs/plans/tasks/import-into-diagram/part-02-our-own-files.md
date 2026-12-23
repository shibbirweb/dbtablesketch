# Part 2: Our own files

## Goal

A `.dbts.json` file imports into a diagram that has objects: new ids, every reference whole, clashes of groups and enums handled, types converted to the diagram's dialect, its own layout kept (IM-11.1 to IM-11.5).

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, IM-11 and IM-03 (`grep -n`).
3. The files the Code section names.

## Known facts

- `JsonImporter` (`import/json_importer.rs`, `ts-core/import/json-importer.ts`) reads the whole file; the parse runs in `import.wasm`. The paste gives new ids and moves everything by one offset (`Shift`).
- The paste already gives clashing tables `_copy` names (`TakenTableNames`). An enum with a taken name joins the one of the diagram, whatever its values are; a group is always added, with its name as it is.
- The dialect conversion is `change_dialect(context, dialect)` in `dialect_conversion/change_dialect.rs` (`dialect-conversion/change-dialect.ts`). It works on an `OperationContext`, answers `columns_without_exact_match`, and is in `core.wasm` already. SQL Server has no conversion yet: `unsupported`.
- The reader's words for a newer file name both versions (`file_format/read.rs`), but the importer refuses it with words of its own that name none.
- Fixtures: `packages/file-format/fixtures/` `upgrade/` (versions 0 to 5), `newer/` and `invalid/`.
- The dialog shows `labels.existingTables(reading.conflicts)` (`features/canvas-ui/import-dialog/import-dialog.svelte`, `i18n/editor-messages.ts`).

## Code

Files: `requests/import-requests.ts` and `import/import_requests.rs`; new `import/convert-import.ts` and `convert_import.rs`; `json-importer.ts` and `json_importer.rs`; `operations/paste-operations.ts` and `paste_operations.rs`, `operation_types.rs` with the generated protocol types; new shared cases `packages/core-protocol/fixtures/import-our-files/`; `i18n/editor-messages.ts`; `docs/plans/09-core-interface.md`; this README.

1. **Types first** (IM-11.4). When `import.parse` finishes and the format is `dbtablesketch` with another dialect than the diagram's, `convertImport` builds a diagram of the parsed schema and layout, runs the existing `change_dialect` on it with a recorder nobody keeps, and stores the result as the parsed import, with the diagram's dialect. Every entry of `columns_without_exact_match` becomes a warning with no line, in the words the dialect change uses for the same thing. The result's `dialect` stays the file's own; the general warning "column types are kept as written" is not given then. No conversion for the pair: today's warning, types as written.
   `import.apply` calls the same function again, for a diagram whose dialect changed in between (as D4). Other formats keep their types as written (D9). Name, dialect and settings of the file are never applied; test it.
2. **Clashes** (IM-11.2), for our own files (D7). `conflicts` keeps the names of tables; new `conflicting_groups` and `conflicting_enums` hold names too, empty for other formats. Groups compare by name key, enums by schema and name key.
   - Keep both: `objects.paste` gets an optional `renames_clashes`; with it a clashing enum or group is added as `<name>_copy`, then `_copy_2`, as tables are, and the imported columns use the renamed enum. Without it a paste does what it does today.
   - Override: a clashing group is deleted first and its members that are not overridden stay, without a group; a clashing enum keeps its id and takes the file's values and comment (`enum.update`), so the columns that use it stay whole, and the paste joins it (D8). All in the one undo step.
3. **The dialog** says what clashes: tables as today, then groups and enums, each only when there are any; the clash step shows when any of the three has a name. Same component on the design preview, whose sample has none: it has to look as before.
4. **Refusals** (IM-11.5): a newer file, readable or not, is refused with one message naming its version and the version this app reads. An invalid file gives its first problem with its JSON path in the message; `problems` keeps all.
5. **Tests**, titles by criterion, both cores from the shared cases: a full file (tables, enums, groups with members, notes, relationships, line waypoints, records) into a diagram that has the same ids, checked for new ids and for every reference resolving; both clash choices for a group and an enum; positions relative to each other unchanged, waypoints too; every dialect pair that converts, one type without an exact match in the log; each `upgrade/` file; both `newer/` files; the `invalid/` files; undo gives the old document byte for byte and redo the same ids.
6. **Size:** `core.wasm` has 5,314 bytes left on this branch, so reuse what is there, and do in the parse (`import.wasm`) what needs no diagram. Write both sizes in Handoff. CI builds this branch merged with `develop`: once `laravel-migrations` is merged there, `core.wasm` and the total pass their budgets by about 1,500 bytes each before this part adds any. If the `js` job fails for that alone, leave it, write the numbers in Handoff and end the part as done; never raise a budget (D6).
7. `09-core-interface.md`: the new fields and the conversion. No CHANGELOG line: part 4 adds it.

## Steps

1. `git pull` on `feat/import-into-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every criterion of IM-11 has a test in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; an import into an empty diagram gives what it gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
