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
- [ ] Part 2 History, tables and columns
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

## Handoff

- Done: part 1. `dbtablesketch-core` answers protocol messages: `protocol/` (envelope, the ten error codes as `ErrorCode` and `CoreFailure`, `REQUEST_TYPES`, `Bytes`, capabilities, `javascript_text` for messages that name a given value as `String(value)` does), `session/` (`CoreState` with revision, saved revision, `replace_document`, `mark_saved`, `emit`; the `history` and `dirty` events; the seven session requests in `SESSION_REQUESTS`), `core.rs` (`Core`, `CoreEnvironment`, the request registry and dispatch in the TypeScript core's order: id, `v`, known type, handler, payload object). Small helpers the Code list did not name: `defaults.rs` (`new_diagram`, `default_settings`), `field_checks.rs` (`check_fields`, `SETTINGS_FIELD_CHECKS`, `is_column_type`, `is_color` and friends, with the TypeScript messages), `ids.rs`, `timestamps.rs`. The harness crate `crates/dbtablesketch-core-harness` (binary, README, `passing-checks.txt` with 13 checks: the 5 envelope checks and 8 session checks), the Bun test `CR-03.3 ...` in `tests/native-rust-core.test.ts`, the Ubuntu `rust` job step "Conformance suite against the native Rust core (CR-03.3)", and `changes.ts` running the Rust job for `packages/core-protocol/` (test in `workflow-gates.test.ts`).
- How operations plug in (part 2): add an `operations/` module with one type per operation and a registry; add `EDITING_REQUESTS` (`apply`, `undo`, `redo`) and chain it in `core.rs` `request_handlers()`; add `op:<name>` per registered operation in `protocol/capabilities.rs` `core_capabilities()`. `CoreState::replace_document` emits `HistoryStatus::empty()` now: switch it to the real history's status. `require_editable_document` returns `&Diagram`; add a mutable variant for `apply`, and a `commit_change` (revision + 1, `meta.updated_at` from `environment.now_text()`, `meta.app_version` from `state.app_version`, then `changed`, `history`, `dirty`). Responses are built with `serde_json::json!`, whose objects sort keys; the checks compare with `sameJson`, which ignores key order.
- Left: parts 2 to 5.
- Decisions: D4 to D7.
- Files: `crates/dbtablesketch-core/src/{core.rs,defaults.rs,field_checks.rs,ids.rs,timestamps.rs,lib.rs}`, `crates/dbtablesketch-core/src/protocol/`, `crates/dbtablesketch-core/src/session/`, `crates/dbtablesketch-core-harness/`, `Cargo.lock`, `tsconfig.json`, `.github/workflows/ci.yml`, `scripts/ci/changes.ts`, `scripts/ci/workflow-gates.test.ts`.
- Pull request: #670 (draft).
- CI on `07f2b4e`: 26 of 29 checks pass, including all three `rust` jobs (CR-03.3 ran in the Ubuntu job: 1 pass, 0 fail) and CodeQL; `acceptance` is skipped as usual. `performance` failed twice (first run and one re-run): PF-01.5 with 2,000 tables at 15% had one task of 52 to 55 ms against the 50 ms budget, and `passed` fails with it. This part changes nothing in `apps/web` (only `crates/`, the `rust` job, `scripts/ci/` and the root `tsconfig.json`), so it is the known near-flake, not caused here; the adviser re-runs it (`gh run rerun --failed`) without a session.
- Open questions: none. No TypeScript core bug found.
