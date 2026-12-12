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
- [ ] Part 3 Indexes, types and settings
- [ ] Part 4 Relationships, groups and notes
- [ ] Part 5 Layout, objects and records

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

## Handoff

- Done: part 2. `apply`, `undo`, `redo` (`src/editing/apply.rs`, `EDITING_REQUESTS`, chained in `core.rs`), with `run_operations` (all or nothing, `op_index` added to every failure, `unsupported` for a protocol operation without a registered type), `History` (`editing/history.rs`: labels, `merge_key`, 500 steps, redone entries never merge), `ChangeRecorder` (`editing/change_recorder.rs`, D8). `CoreState` gained `history`, `view`, `require_editable_document_mut` and `commit_change` (revision, `meta.updated_at` and `app_version`, then `changed` with ids, index, removed and counts, `history`, `dirty`); `replace_document` clears the history and announces its real status. The eight table and column operations in `operations/table_operations.rs` and `column_operations.rs`, with `delete_objects.rs` (relationship, table and column cascades) and `primary_key.rs`. New helpers: `document_lookup.rs` (`collect_object_ids`, `require_table`, `require_column` returning `ColumnPlace`, `require_unused_ids`, `not_found` naming ids as `String(value)` does, reference checks, `ids_in_table`), `geometry.rs` (D10), `protocol/palette.rs` (`next_table_color`), and in `defaults.rs` `build_table`, `build_column`, `DEFAULT_TABLE_WIDTH`, `name_key`; `field_checks.rs` gained the table and column checks and `with_field_changes`. Rust unit tests in `editing/tests.rs` (rollback details, unsupported operations, primary key conflict, column delete cascade and undo, duplicate names and unlocked layout, palette turn, undo and redo events) and `editing/history.rs`. `passing-checks.txt`: 34 checks (13 from part 1 and 21 new: the editing rules, the eight table and column operation checks, and three read-only, no-document and serialize checks that needed `apply`).
- How operations plug in (part 3): one unit struct per operation implementing `operations::Operation` (`name`, `apply(operation fields, context)`) in a file per area (`index_operations.rs`, ...), and one line in `OPERATIONS` in `operations/mod.rs`; `hello` reports `op:<name>` from that list by itself. Read the document through `context.document`, compute owned values first, then change it only through `context.recorder` (`replace`, `insert_at`, `remove_at`, `set_entry`, `remove_entry`, each with a locator closure such as `move |document| &mut document.schema.tables[table_position].indexes`), report ids with `context.change.touch(...)` and `mark_schema_changed()`. Reusable: `require_list_position` (column_operations), `require_position` and `unique_table_name` (table_operations), `require_no_other_primary_key` with `PrimaryKeyException { index_id, .. }`, `with_field_changes` with a new `*_FIELD_CHECKS` list per object kind.
- Waiting on part 3 (skipped now): the default table color check (needs `op:settings.update`), IX-02.2 (needs `op:index.add`, `op:index.update`), the enum delete conflict (needs `op:enum.delete`); `op:layout.move` checks wait on part 5.
- Left: parts 3 to 5.
- Decisions: D8 to D10.
- Files: `crates/dbtablesketch-core/src/{core.rs,defaults.rs,document_lookup.rs,field_checks.rs,geometry.rs,lib.rs}`, `src/editing/`, `src/operations/`, `src/protocol/{mod.rs,capabilities.rs,palette.rs}`, `src/session/mod.rs`, `crates/dbtablesketch-core-harness/passing-checks.txt`.
- Pull request: #670 (draft).
- CI on `508c7b7`: all 29 check runs done, 28 pass and `acceptance` is skipped as usual. The three `rust` jobs pass (CR-03.3 in the Ubuntu job: 34 checks, none failing) and so does CodeQL. `performance` failed the first time on PF-01.5 with 2,000 tables (the 50 ms task budget, the known near-flake; this part changes nothing in `apps/web`) and passed on its one re-run, and `passed` with it.
- Open questions: none. No TypeScript core bug found.
