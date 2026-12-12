# rust-core-editing The Rust core answers messages and edits diagrams (#252, CR-03)

The second CR-03 task (#252, the Rust core crate). The first (`archive/rust-core-model/`, #663) gave `dbtablesketch-core` the model and the file format. This one makes the Rust core a core: it answers protocol messages (`09-core-interface.md`), runs the session requests (`hello`, `new`, `open`, `close`, `serialize`, `stats`, `diagram.summary`, `cancel`), applies every Phase 1 operation with undo and redo, and is driven by the existing conformance suite (`packages/core-protocol/conformance/`) through a native harness, so each part proves its operations with the same checks the TypeScript core passes.

CR-03.3 ("the conformance suite passes against the native Rust core ... with no check skipped") is ticked only when every check passes, which needs the later CR-03 tasks too (validation, import, export, viewing, layout). The suite skips a check whose capabilities the core does not report in `hello`, so the Rust core reports only what it implements, and a committed list of the checks it passes grows part by part and may never shrink.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-core-editing part N from docs/plans/tasks/rust-core-editing/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/rust-core-editing` (the only feature worktree) | 2026-12-12 |
| Branch | `feat/rust-core-editing` from `origin/develop` at `ab124e0`; each part pulls it first | 2026-12-12 |
| Commits | `<type>:[#252] summary` (`feat:` for crate code, `test:` for harness and suite wiring, `ci:` for the workflow, `docs:` for the plan) | 2026-12-12 |
| Pull request | #670 (draft; part 5 marks it ready) | 2026-12-12 |
| CI | every part | 2026-12-12 |
| Issues | #252 (CR-03, the feature); part sub-issues #665 to #669 (label `part`) | 2026-12-12 |
| Criteria | CR-03.3 in `docs/plans/acceptance/07-platform.md` (its test is written here and named for it, but it is ticked only when no check is skipped, after later tasks) | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-core-editing`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; RL-09.2 and PF-01.5 are known near-flakes, re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` stays pure (CR-03.11 is checked in CI): message handling, session state, operations and history live in it as plain functions and types; reading stdin and writing stdout live only in the harness crate (part 1). Operations are a registry, one type per operation (AGENTS.md: never a growing `match` for new formats and rules; a `match` that maps an operation name to its registered handler is fine).
- The TypeScript core (`apps/web/src/lib/core/ts-core/`) is the reference: port each operation's rules from its file, keep error codes and messages the same, and change nothing on the TypeScript side; a TypeScript bug found on the way goes into Decisions and Handoff for the adviser.
- The list of conformance checks the Rust core passes (part 1 creates it) only grows. A part that makes a passing check fail has broken something.
- Rust: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked` locally, then `cargo clean` after the last cargo command. Never run Playwright locally. No CHANGELOG line: nothing a user sees changes yet.
- Never read a file through a path with a glob or `..` outside the worktree; find the exact path first (an earlier part stopped on a permission prompt that way). Never add a deliberately bad dependency to a real `Cargo.toml` to prove a check fails; prove it on a sample.
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/rust-core-editing/`.

## Shared result files

- `crates/dbtablesketch-core-harness/passing-checks.txt` (part 1 creates it): one conformance check name per line, sorted; the harness test fails when a listed check does not pass, and prints any passing check missing from the list so the part adds it.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-envelope-session-and-harness.md` | opus | #665 | The protocol envelope and session requests in the core; a harness crate that speaks the protocol over standard input and output; a TypeScript transport and a test that runs the conformance suite against it in CI; `passing-checks.txt` |
| 2 | `part-02-history-tables-and-columns.md` | opus | #666 | `apply`, undo and redo with the revision and history rules; table and column operations |
| 3 | `part-03-indexes-types-and-settings.md` | opus | #667 | Index, check, enum, schema, dialect, settings and diagram operations |
| 4 | `part-04-relationships-groups-notes.md` | opus | #668 | Relationship, group and note operations |
| 5 | `part-05-layout-objects-records.md` | opus | #669 | Layout, objects (delete, paste, recolor) and records operations; the pull request ready |

## Status

- [x] Plan drafted 2026-12-12.
- [x] Part 1 Envelope, session requests and harness (2026-12-12: 13 conformance checks pass, none fail)
- [x] Part 2 History, tables and columns (2026-12-12: 34 conformance checks pass, 21 new, none fail)
- [x] Part 3 Indexes, types and settings (2026-12-12: 54 conformance checks pass, 20 new, none fail)
- [x] Part 4 Relationships, groups and notes (2026-12-12: 67 conformance checks pass, 13 new, none fail)
- [x] Part 5 Layout, objects and records (2026-12-12: 84 conformance checks pass, 17 new, none fail; every protocol operation registered)

## Decisions

- D1 (2026-12-12, adviser): the native Rust core is driven by the existing TypeScript conformance suite through a small harness binary in its own crate (`crates/dbtablesketch-core-harness`, standard input and output, one JSON message per line), not by a Rust port of the suite. Reason: CR-03.3 asks for the same suite the TypeScript core passes; one suite for both cores is the point of CR-05, and the core stays free of I/O.
- D2 (2026-12-12, adviser): the operations are split across four parts by area, following the TypeScript core's files in `ts-core/operations/`. Reason: 61 operations in about 1,850 lines of TypeScript; one area per session keeps each part's context small.
- D3 (2026-12-12, adviser): every part on Opus. Reason: undo, redo and each operation's rules must equal the TypeScript core's results exactly, which is subtle.

- D4 (2026-12-12, part 1): bytes. Inside the core's JSON messages, file bytes are one marker object, `{ "$bytes": [72, 105] }` (`protocol::Bytes(Vec<u8>)`, `Bytes::from_json`, `into_json`); the harness turns that into `{ "$bytes": "<base64>" }` on the pipe and back (crate `base64` 0.22, MIT OR Apache-2.0, in the harness only). Reason: the recommended option; the core holds `Vec<u8>` and needs no base64, so the WASM build (CR-04) can hand bytes over as they are.
- D5 (2026-12-12, part 1): the entry point is `Core::new(app_version)` and `Core::handle_message(&mut self, message: &serde_json::Value, environment: &mut dyn CoreEnvironment) -> Vec<Value>` (events in order, then the response). `CoreEnvironment` gives `now_milliseconds` and `fill_random_bytes`, with `now_text()` (the `toISOString` form, `timestamps::iso_timestamp`) and `new_id()` (UUIDv7, `ids::new_uuid_v7`) built on them. Reason: UUIDv7 ids need random bytes as well as the time, and the core cannot read either; tests pass fixed ones (`FixedEnvironment` in `core.rs` tests).
- D6 (2026-12-12, part 1): no `issues` event on `new` and `open` yet (the TypeScript core sends one after `dirty`), since the Rust core has no validation; the validation task adds it in `CoreState::replace_document`. No check that runs now needs it (the validation checks need `validate`).
- D7 (2026-12-12, part 1): the transport (`process-transport.ts`) and the test sit in `crates/dbtablesketch-core-harness/tests/` and import the suite by relative path, so the `rust` job needs no `bun install`. The root `tsconfig.json` now includes `crates/**/*.ts` so they are type-checked by `bun run check` (one file outside the Review list). `cancel` always answers `not_found` (no jobs yet, as the TypeScript core with none running); `stats.wasm_memory_bytes` is 0 natively.

- D8 (2026-12-12, part 2): undo follows the TypeScript recorder, not document snapshots. `ChangeRecorder` keeps one `UndoStep` (`Box<dyn FnOnce(&mut Diagram)>`) per change: the old value plus a locator closure that finds the place again (a table by its position, a layout map). Steps run newest first, so positions stay valid. An update replaces the whole object (the table for `table.update`, the column for `column.update`), so a step holds one table or column, never the diagram. Reason: the recommended option; memory grows with the edit, not the diagram (PF-02).
- D9 (2026-12-12, part 2): update fields go through JSON: `field_checks::with_field_changes` checks the `set` fields with the TypeScript messages, writes them over the serialized object and reads it back as the model type (`with_fields`, also used by `build_table` and `build_column`). A value the checks pass but the model refuses (not reachable from the suite) fails with `invalid_op` "<place>: the fields do not make a valid object". Known difference: `serde_json` maps are sorted, so when one object has two bad fields the Rust core names the first alphabetically, the TypeScript core the first given; same code, only that message differs.
- D10 (2026-12-12, part 2): `issues_changed` is always false and no `issues` event is sent until the validation task (extends D6); `changed.upserted` is empty until `viewport.set` (viewing task). The index entries are real: `geometry.rs` ports `geometry.ts` (`index_entry_for`, heights, `ViewOptions` in `CoreState::view`, default until `view.set`).

- D11 (2026-12-12, part 3): the type catalog port (`src/type_catalog/`) holds every MySQL and PostgreSQL entry in full (name, aliases, params, family, supports, description, `is_listed`), not only the fields the conversion reads, so `catalog.get` can list it later without a second port; the `functions` lists are left for that task. `column_type_text.rs` sits at the crate root as `column-type-text.ts` does in the TypeScript core (the validation task's `unknown_type` warning uses it too). The index, check, schema and enum lookups (`require_index`, `require_check` with `CheckPlace`, `require_schema`, `require_enum`) went into `document_lookup.rs` next to part 2's, since `delete_objects.rs` and the operations share them. Reason: the Code section's files, plus the smallest places shared code fits.
- D12 (2026-12-12, part 3): `apply` returns `dialect_change` from `ChangeTracker::set_dialect_change` (the batch's last `dialect.change` wins, as in the TypeScript core); `AppliedStep` carries it. `undo` and `redo` return only the revision, as in the TypeScript core.

- D13 (2026-12-12, part 4): the ports keep the TypeScript core's touch order and schema flags exactly, since `changed.ids` and `removed` follow them: note operations (`note.add`, `note.update`, `note.delete`) never mark the schema changed; a member that joins a group touches the group it left first; `group.delete` with `delete_members` deletes member tables by id in document order (positions shift as they go), so each table's group is touched before the member notes. `delete_relationship`, `delete_note` and `delete_group` (with `GroupMembers::{Keep, Delete}`) take the id or position as `objects.delete` will in part 5. A new group is sized from `index_entry_for` with the default view options, as `indexEntryFor`'s default argument does in the TypeScript core.

- D14 (2026-12-12, part 5): `objects.paste` reads the payload into typed parts (`src/clipboard.rs`, `read_clipboard_payload`). The TypeScript core checks only the format, `schema`, `layout` and the six lists, then trusts the rest; where a schema, an enum or a layout map is not one the Rust model can hold, the Rust core fails with `invalid_op` "objects.paste: the payload has an invalid <part>" instead. Pasted groups and notes start from the `group.add` and `note.add` defaults with the copied fields over them (the TypeScript core keeps only the copied fields). Payloads `clipboard.copy` writes have every field, so both cores give the same diagram. Layout operations write the whole layout entry through the recorder (`set_entry`) instead of one field at a time; undo gives the same document.
- D15 (2026-12-12, part 5): with every operation registered, `unsupported` is reached through `run_operations_with(registry, ...)` (`editing/apply.rs`; `run_operations` passes `OPERATIONS`): `a_known_operation_without_a_registered_type_is_unsupported` passes an empty registry. `find_operation` became `find_operation_in(registry, name)`. Two tests in `operations/mod.rs` read `operationTypes` from `packages/core-protocol/src/operations.ts` (`include_str!`, as the file format schema is read): `OPERATION_TYPES` equals it in order, and every name has a registered type and `op:<name>` in `hello`.
- D16 (2026-12-12, part 5): `layout.move` moves only the ids it is given, as `layout-operations.ts` does; part 5's Known facts said a group's members move with it, but the TypeScript core (the reference) does not do that, so neither does the Rust core.

## Handoff

- Done: part 5, the last part. Twelve operations, one type each, registered in `OPERATIONS`, so every protocol operation is in `hello`: `operations/layout_operations.rs` (`layout.move`, `layout.resize`, `layout.collapse`, `layout.lock`, `layout.bend`, `layout.route` with JavaScript's `Math.round`, `layout.flow`), `operations/bulk_operations.rs` (`objects.delete` through the per-kind deletes, `objects.recolor`), `operations/records_operations.rs` (`records.set`, `records.update_cells`) and `operations/paste_operations.rs` (`objects.paste`, reading `src/clipboard.rs`), with the TypeScript messages and codes. `table_operations.rs` gained `copy_table_name`; `build_relationship` and `is_record_value` are public for the paste. Rust unit tests in `editing/tests.rs`: layout changes are not schema changes and their failures, line bend, route and flow, mixed delete and recolor with undo, records cell failures, a paste with schemas, enums, groups, tables and notes with undo and redo; `clipboard.rs` tests; the two protocol list tests (D15). `passing-checks.txt`: 84 checks (67 before, 17 new: every layout, objects and records operation check, `objects.paste` refusing a non-payload, and the two editing checks that need `layout.move`).
- Left: nothing in this plan. 32 of the suite's 116 checks are still skipped, each waiting for a later CR-03 task, none for an operation: validation (`validate`, 4), import (`import.parse`, `import.apply`, `import:sql`, `import:dbtablesketch`, `open:sql`, 7, two also need export or `clipboard.copy`), export (`export:json`, `export:sql`, 2), viewing (`viewport.set`, `render.get`, `index.get`, `object.get`, `view.set`, `search`, 10), clipboard (`clipboard.copy`, 3: the paste round trips), catalog (`catalog.get`, `enums.get`, 2), layout (`layout.auto`, 1). CR-03.3 stays unticked until none is skipped.
- Decisions: D14, D15, D16.
- Files: `crates/dbtablesketch-core/src/{clipboard.rs,lib.rs,field_checks.rs}`, `src/operations/{mod.rs,layout_operations.rs,bulk_operations.rs,records_operations.rs,paste_operations.rs,table_operations.rs,relationship_operations.rs}`, `src/editing/{apply.rs,tests.rs}`, `crates/dbtablesketch-core-harness/passing-checks.txt`.
- Pull request: #670 (draft until CI on this part's commit passes, then ready).
- Open questions: none. No TypeScript core bug found.
