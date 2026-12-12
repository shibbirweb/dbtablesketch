# rust-core-import The Rust core imports SQL and diagram files (#252, CR-03)

The fourth CR-03 task (#252, the Rust core crate). After the model (#663), editing (#670) and viewing (#675) tasks, 101 of the conformance suite's 116 checks pass natively. This task adds import: the `import.parse`, `import.apply` and `import.discard` requests, import jobs with `progress` and `cancel`, the JSON importer, and the SQL importer on sqlparser-rs, as D3 decided from spike #306 (our own statement splitter and AST reader, a token pre-pass for `AS IDENTITY (SEQUENCE NAME ...)`, sqlparser pinned exactly). `open` of SQL comes with it. It covers CR-03.5 (the 13 SQL fixtures read with the TypeScript tests' counts), CR-03.6 (a statement that cannot or need not be read is a warning, never a failed file) and CR-03.12 (sqlparser pinned exactly, checked in CI, and a test that fails when an upgrade changes a count), in `docs/plans/acceptance/07-platform.md`, and the 8 import checks still skipped.

Spike #306's code is on the unmerged branch `origin/spike/sqlparser-coverage` (`spikes/sqlparser-coverage/src/statement_splitter.rs`, `extraction.rs`, `gap_workaround.rs`), and spike #307 copied the splitter and extraction into `spikes/wasm-bundle-size/import-module/` on `origin/spike/wasm-bundle-size`. Parts 2 to 4 start from those files where they fit, and the TypeScript importer (`apps/web/src/lib/core/ts-core/import/`) is the reference for what the payload holds.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-core-import part N from docs/plans/tasks/rust-core-import/README.md.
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
| Worktree | `worktrees/rust-core-import` (the only feature worktree) | 2026-12-12 |
| Branch | `feat/rust-core-import` from `origin/develop` at `c535edc`; each part pulls it first | 2026-12-12 |
| Commits | `<type>:[#252] summary` (`feat:` for crate code, `test:` for tests and fixtures, `ci:` for the workflow, `docs:` for the plan) | 2026-12-12 |
| Pull request | #681 (draft; part 4 marks it ready) | 2026-12-12 |
| CI | every part | 2026-12-12 |
| Issues | #252 (CR-03, the feature); part sub-issues #677 to #680 (label `part`) | 2026-12-12 |
| Criteria | CR-03.5, CR-03.6, CR-03.12 in `docs/plans/acceptance/07-platform.md` (tests name them; the adviser ticks them at the fold) | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-core-import`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; PF-01.5, PF-03.1 and RL-09.2 are known near-flakes, re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` stays pure (CR-03.11 is checked in CI). The import code sits behind a cargo feature (`import`, on by default), so CR-04 can build `core.wasm` without it and `import.wasm` with it (`10-architecture.md`, `crates/dbtablesketch-wasm/`; D11). Importers are a registry (one type per format), as in the TypeScript core.
- The TypeScript core is the reference: the same codes, messages, warnings (sorted by line), `skipped` entries, stats and payload as `import/` and `requests/import-requests.ts`. Never change the TypeScript core.
- `crates/dbtablesketch-core-harness/passing-checks.txt` only grows.
- Rust: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked` locally, build the harness and run its Bun test (its README says how), then `cargo clean` after the last cargo command. Never run Playwright locally. No CHANGELOG line: nothing a user sees changes yet.
- Read spike code with `git show origin/spike/sqlparser-coverage:<path>` (or `origin/spike/wasm-bundle-size`), never by checking the branch out. Never read a file through a path with a glob or `..` outside the worktree. Never add a deliberately bad dependency to a real `Cargo.toml`.
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/rust-core-import/`.

## Shared result files

- `crates/dbtablesketch-core-harness/passing-checks.txt`: grows part by part.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-import-requests-and-jobs.md` | opus | #677 | `import.parse`, `import.apply`, `import.discard`, jobs with `progress` and `cancel`, the 10 MB limit, the importer registry and the JSON importer; the `import` cargo feature |
| 2 | `part-02-statement-splitter-and-pin.md` | opus | #678 | The SQL statement splitter (from spike #306), the identity pre-pass, dialect detection; sqlparser pinned exactly with a CI check (CR-03.12) |
| 3 | `part-03-sql-tables-and-columns.md` | opus | #679 | The SQL reader's tables, columns, types, defaults and identity into the import payload, with warnings and `skipped` per statement |
| 4 | `part-04-sql-keys-and-fixtures.md` | opus | #680 | Keys, relationships, indexes, comments and enums; `open` of SQL; the 13 fixtures with the TypeScript tests' counts (CR-03.5) and the no-failed-file rule (CR-03.6); the count test of CR-03.12; the pull request ready |

## Status

- [x] Plan drafted 2026-12-12.
- [x] Part 1 Import requests, jobs and JSON import (2026-12-12: 104 checks pass natively, 3 new)
- [x] Part 2 Statement splitter and sqlparser pin (CR-03.12) (2026-12-12: the splitter gives the TypeScript lines on all 13 fixtures; `import:sql` not reported yet, D6)
- [x] Part 3 SQL tables and columns (2026-12-12: all 13 fixtures give the whole TypeScript result, ids, keys, indexes and relationships included; `import:sql` reported, 106 checks pass natively, 2 new)
- [x] Part 4 SQL keys, open of SQL and the 13 fixtures (CR-03.5, CR-03.6) (2026-12-13: `open` of SQL passes its check, 107 checks pass natively; the CR-03.12 count test passes; the pull request is ready)

## Decisions

- D1 (2026-12-12, adviser): import is one task of four parts: requests and jobs first (the JSON importer proves them), then the SQL splitter, then the reader in two halves. Reason: the TypeScript importer is about 2,500 lines; each half of the reader is a session's work.
- D2 (2026-12-12, adviser): the import code is behind an `import` cargo feature from the start. Reason: D11 builds `core.wasm` without the parsers and `import.wasm` with them; a feature now avoids moving code in CR-04.
- D3 (2026-12-12, adviser): every part on Opus. Reason: parser behavior and equal payloads are subtle.
- D4 (2026-12-12, part 1): a job is state on the core, advanced in slices. A handler that starts one calls `CoreState::start_job` (which announces the first `progress`) and returns `Ok(Value::Null)`; `Core::handle_message` then holds the response back and keeps the job in `CoreState::jobs` with its request id. `Core::has_pending_work` and `Core::run_pending_work(environment)` advance the oldest job by one slice of about 20 ms (`jobs::WORK_MILLISECONDS_PER_SLICE`, the caller's clock): a `progress` event, or the last `progress` (`done` equal to `total`) and the response. A cancelled job, or one whose diagram `new`, `open` or `close` replaced (`CoreState::session_number`), fails with `cancelled` at the start of its next slice. The harness reads standard input on a thread and calls `run_pending_work` whenever no message is waiting; the WASM wrapper (CR-04) will drive the same two calls from the worker's event loop. Reason: the core stays synchronous and pure, and a `cancel` reaches it between slices.
- D6 (2026-12-12, part 2): `hello` does not list `import:sql` until the SQL reader passes the conformance check "import.parse reads SQL DDL ..." (part 4, or part 3 if it does). `Importer::is_reported()` (default `true`) filters `import_formats()` in `protocol/capabilities.rs`; `SqlImporter::is_reported` returns `false`, and `import.parse` of SQL works meanwhile. Reason: Known fact 6 of part 2 was wrong: the harness test fails on every check that runs and fails, listed or not, and reporting `import:sql` runs the SQL DDL check, which needs the schema builder. With `import:sql` reported, the cancel check passed locally (the SQL DDL check was the only failure), so the slices work.
- D7 (2026-12-12, part 2): the statement boundaries come from a Rust port of the TypeScript `StatementScanner`'s rules (strings, quoted names, dollar quotes, comments, versioned comments, `DELIMITER`, psql meta commands, `COPY ... FROM stdin` data), not from cutting sqlparser's tokens at the delimiter; each statement's text (from its first token, or the `/*!` that opens it, to the delimiter) is then tokenized once by sqlparser and its spans moved to the whole input. Reason: "no statement started" needs the scan anyway, sqlparser's tokens differ from the TypeScript scanner's in places (`/*M!` is a plain comment to sqlparser, `$$` in MySQL), and the TypeScript lines are the reference; a tokenizer error then stays with its own statement.
- D8 (2026-12-12, part 3): the reader reads sqlparser's tokens, not its AST. `token_reader.rs` ports the TypeScript `TokenReader` over `TokenWithSpan` (each token seen as one of the TypeScript kinds: word, quoted, string, number, symbol), and `column_definition.rs`, `table_constraint.rs` and `statement_kinds.rs` port the TypeScript rules on it. sqlparser still decides whether a statement can be read: a kind whose `needs_parse` is true (CREATE TABLE, CREATE INDEX, CREATE TYPE AS ENUM, COMMENT ON, and ALTER TABLE when an action reads something) is parsed first, and a failure is the warning `This statement could not be read (<sqlparser's message>)` plus a skipped entry (CR-03.6). Only those statements are parsed, so INSERT data is never parsed. Reason: the payload keeps text as written (defaults, checks, computed columns, `ON UPDATE`, summaries) and sqlparser's AST cannot give it back: `DataType` has no span, `Expr::Cast` spans only its operand, and `Display` rewrites the text. The Code section's `ColumnDef` reading would not match TypeScript.
- D9 (2026-12-12, part 3): part 3 ported the whole reader, keys, indexes, CREATE INDEX, ALTER TABLE and foreign key resolution too, and its test compares the whole payload, ids included, with no projection. Reason: table-level keys inside CREATE TABLE and pg_dump's `ALTER TABLE ... ADD CONSTRAINT` and `ALTER COLUMN ... SET DEFAULT` set the column flags and defaults the projection compares, so a projection without them would have hidden real differences; the remaining TypeScript was small once the reader existed.
- D10 (2026-12-12, part 3): three changes outside the reader made the fixtures match. (1) Two more PostgreSQL parse pre-passes, run in `POSTGRESQL_PRE_PASSES` after the identity one: `generated_column_pre_pass.rs` adds `STORED` after `GENERATED ALWAYS AS (...)` without `STORED` or `VIRTUAL` (Pagila's `film`, Known fact 6), and `index_on_only_pre_pass.rs` drops the `ONLY` of `CREATE INDEX ... ON ONLY` (Pagila's `payment_uuid_key`). Only the parse sees them; `ParsedStatement::tokens` is now the tokens as written. (2) The splitter records where MySQL versioned comment markers are (`/*!50001`, `/*M!100100`, `*/`) and tokenizes each statement with them as spaces, because sqlparser gave the tokens inside `/*!...*/` spans 8 columns early and read a `*/` an earlier statement opened as `*` and `/`. (3) `packages/core-protocol/fixtures/sql-import/` is in `.prettierignore`, since the files are the importer's exact output.
- D11 (2026-12-13, part 3): the conformance harness is built with a `conformance` cargo profile (root `Cargo.toml`: dev with `opt-level = 1`) in CI and in the harness README, at `target/conformance/dbtablesketch-core-harness`. Reason: once `import:sql` was reported, the cancel check ran and failed on CI with "the import reported no progress": it waits about 500 ms for the first `progress` of a 4 MB input, and the debug harness took about 310 ms locally to get there (the harness turns the base64 bytes into a JSON array of 4.3 million numbers the core reads back), so a slower runner missed it. With `opt-level = 1` it takes about 63 ms; debug assertions and overflow checks stay on.
- D12 (2026-12-13, part 4): `open` of SQL checks only the input's size (`check_import_size`, split out of `check_import_request`) and starts the parse with a payload that holds only the format, so a stray `dialect` on an `open` request is ignored, as TypeScript's `checkImportRequest({ bytes }, "open")` does. `OPEN_FORMATS` became `protocol::open_formats()`: `dbtablesketch`, plus `import::IMPORTED_OPEN_FORMATS` (`sql`) with the feature. `new` and `open` of SQL share `session::new_session_diagram`; `import.apply` and `open` share `import::paste_operation`. Reason: the Code section's own names where they fit; the split keeps TypeScript's checks for `open`.
- D5 (2026-12-12, part 1): the CI step "Core builds without the import feature (D11)" builds the core natively and for WebAssembly with `--no-default-features` and runs its library tests without the feature (one test checks `import.parse` is then `unsupported`). Reason: the plan asked for both builds; the tests are cheap and cover the capabilities without import.

## Handoff

- Done: part 4. `open` of SQL: `open_request` (`src/session/requests.rs`) detects the format as TypeScript does (`import::detect_open_format`: JSON-looking text is our format, else the importer registry, else our format) and hands an imported format to `import::start_open_imported` (`src/import/open_imported.rs`), which checks the size and runs the parse as an import job (D4: `progress`, `cancel`, and `new`, `open` or `close` stop it); its completion makes a new diagram (`session::new_session_diagram`, shared with `new`; the request's name or `Imported diagram`; the parsed dialect), pastes the import at `FIRST_IMPORT_POSITION` (`import::paste_operation`, shared with `import.apply`; no undo step, revision 0) and answers with the warnings then the skipped statements as `Line <n>: ...` text. `protocol::open_formats()` lists `sql` only with the `import` feature (D12). Unit tests in `src/import/tests.rs`: the TypeScript warnings order and text for one dump, `Imported diagram` and a requested name, `unsupported` for `dbml`, `too_large` and not-JSON at once without a job, and `cancel` and `close` stopping a running open. `tests/sql_import_counts.rs` (`AC: CR-03.5`, `AC: CR-03.12`) checks Known fact 5's counts on the 13 fixtures from the SQL files alone, with a message that an sqlparser upgrade changed a count. `passing-checks.txt` 106 to 107 (the open-of-SQL check). Local: fmt, clippy (with and without the feature), `cargo test`, the harness Bun test, `bun run check`; `cargo clean` ran.
- For the fold: the tests name CR-03.5 (`tests/sql_import_payloads.rs`, `tests/sql_import_counts.rs`), CR-03.6 (`tests/sql_import_payloads.rs`, `sql/tests.rs` `cr_03_6_...`) and CR-03.12 (`tests/sql_import_counts.rs`, `scripts/ci/exact-crate-pins.test.ts`, the CI step "sqlparser is pinned exactly (CR-03.12)"). 107 of 116 conformance checks pass natively (101 before this task). The 9 still skipped wait for other CR-03 work, none for import alone: `layout.auto` (1 check), `catalog.get` (1), `clipboard.copy` (3 checks: copy, paste recreating a copy, `name_copies`; plus "import.apply with override", which needs `clipboard.copy` to compare), and `export` with `export:json` and `export:sql` (3 checks: export json and sql, export of some tables, and the read-only import check that exports). D8 changes the wording of decision D3 in `docs/plans/04-decisions.md`: the SQL reader reads sqlparser's tokens (and parses with it to decide a statement can be read), not its AST.
- Left: nothing in the plan; the adviser checks part 4, merges #681 and folds.
- Known difference kept: a CREATE TABLE (or other reading kind) sqlparser cannot parse is a warning plus a skipped entry in Rust; TypeScript reads what it can of it (for `CREATE TABLE (;` it lists only the skipped entry). That is Known fact 2's rule of part 3.
- Decisions: D1 to D12.
- Files: this folder, `crates/dbtablesketch-core/` (`src/session/requests.rs`, `src/session/mod.rs`, `src/protocol/capabilities.rs`, `src/protocol/mod.rs`, `src/import/open_imported.rs`, `src/import/mod.rs`, `src/import/parse_import.rs`, `src/import/import_requests.rs`, `src/import/tests.rs`, `tests/sql_import_counts.rs`), `crates/dbtablesketch-core-harness/passing-checks.txt`.
- Pull request: #681 (part 4 marks it ready once every check on its head commit passes).
- Open questions: none.
