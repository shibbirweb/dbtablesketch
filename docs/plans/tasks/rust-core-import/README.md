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
- [ ] Part 2 Statement splitter and sqlparser pin (CR-03.12) (2026-12-12, in progress: the SQL importer, splitter, pre-pass and detection are committed; the fixture test and the pin check follow)
- [ ] Part 3 SQL tables and columns
- [ ] Part 4 SQL keys, open of SQL and the 13 fixtures (CR-03.5, CR-03.6)

## Decisions

- D1 (2026-12-12, adviser): import is one task of four parts: requests and jobs first (the JSON importer proves them), then the SQL splitter, then the reader in two halves. Reason: the TypeScript importer is about 2,500 lines; each half of the reader is a session's work.
- D2 (2026-12-12, adviser): the import code is behind an `import` cargo feature from the start. Reason: D11 builds `core.wasm` without the parsers and `import.wasm` with them; a feature now avoids moving code in CR-04.
- D3 (2026-12-12, adviser): every part on Opus. Reason: parser behavior and equal payloads are subtle.
- D4 (2026-12-12, part 1): a job is state on the core, advanced in slices. A handler that starts one calls `CoreState::start_job` (which announces the first `progress`) and returns `Ok(Value::Null)`; `Core::handle_message` then holds the response back and keeps the job in `CoreState::jobs` with its request id. `Core::has_pending_work` and `Core::run_pending_work(environment)` advance the oldest job by one slice of about 20 ms (`jobs::WORK_MILLISECONDS_PER_SLICE`, the caller's clock): a `progress` event, or the last `progress` (`done` equal to `total`) and the response. A cancelled job, or one whose diagram `new`, `open` or `close` replaced (`CoreState::session_number`), fails with `cancelled` at the start of its next slice. The harness reads standard input on a thread and calls `run_pending_work` whenever no message is waiting; the WASM wrapper (CR-04) will drive the same two calls from the worker's event loop. Reason: the core stays synchronous and pure, and a `cancel` reaches it between slices.
- D6 (2026-12-12, part 2): `hello` does not list `import:sql` until the SQL reader passes the conformance check "import.parse reads SQL DDL ..." (part 4, or part 3 if it does). `Importer::is_reported()` (default `true`) filters `import_formats()` in `protocol/capabilities.rs`; `SqlImporter::is_reported` returns `false`, and `import.parse` of SQL works meanwhile. Reason: Known fact 6 of part 2 was wrong: the harness test fails on every check that runs and fails, listed or not, and reporting `import:sql` runs the SQL DDL check, which needs the schema builder. With `import:sql` reported, the cancel check passed locally (the SQL DDL check was the only failure), so the slices work.
- D7 (2026-12-12, part 2): the statement boundaries come from a Rust port of the TypeScript `StatementScanner`'s rules (strings, quoted names, dollar quotes, comments, versioned comments, `DELIMITER`, psql meta commands, `COPY ... FROM stdin` data), not from cutting sqlparser's tokens at the delimiter; each statement's text (from its first token, or the `/*!` that opens it, to the delimiter) is then tokenized once by sqlparser and its spans moved to the whole input. Reason: "no statement started" needs the scan anyway, sqlparser's tokens differ from the TypeScript scanner's in places (`/*M!` is a plain comment to sqlparser, `$$` in MySQL), and the TypeScript lines are the reference; a tokenizer error then stays with its own statement.
- D5 (2026-12-12, part 1): the CI step "Core builds without the import feature (D11)" builds the core natively and for WebAssembly with `--no-default-features` and runs its library tests without the feature (one test checks `import.parse` is then `unsupported`). Reason: the plan asked for both builds; the tests are cheap and cover the capabilities without import.

## Handoff

- Done: part 2. `sqlparser = "=0.64.0"` (`default-features = false`, `std`, optional; `import = ["dep:sqlparser"]`; no `recursive-protection` in `cargo tree`). `crates/dbtablesketch-core/src/import/sql/`: `mod.rs` (`SqlFlavor { MySql, PostgreSql }` with `sqlparser_dialect()`, `flavor_of_dialect`, the dialect rules in `import_dialect`, `SqlImporter` in `IMPORTERS` after `JsonImporter`, `parse_statement`, `SqlParse`), `statement_splitter.rs` (D7), `identity_pre_pass.rs` (`drop_identity_sequence_name`), `dialect_detection.rs` (`detect_sql_dialect`, `looks_like_sql` for `detects`, `detection_sample`; no regex crate), `tests.rs`. Shared fixture `packages/core-protocol/fixtures/sql-statements/statement-lines.json` (with README), checked by `tests/sql_statement_lines.rs` and `statement-lines-fixture.test.ts`: all 13 fixtures give the TypeScript count and lines. `scripts/ci/exact-crate-pins.ts` (+ test, `CR-03.12`) and the CI step "sqlparser is pinned exactly (CR-03.12)" in the `rust` job. `passing-checks.txt` unchanged (104): see D6.
- Shapes part 3 reads: `SqlStatement { first_line: u64, tokens: Vec<TokenWithSpan>, tokenizer_error: Option<String> }` (no whitespace or comments, no delimiter; spans in the whole input's lines). `ParsedStatement { first_line, tokens, result: Result<Vec<Statement>, String> }` from `parse_statement(statement, flavor)` (PostgreSQL runs the identity pre-pass first; `tokens` are the ones parsed, given back by `Parser::into_tokens`). A tokenizer error is `Err(message)` without parsing; a parser error is `Err(error.to_string())`, so it starts with `sql parser error: `. Part 3 words them as the TypeScript importer does. `SqlParse::advance` keeps them in `parsed_statements` (in order) and at the end returns `Finished` with format `sql`, the dialect and an empty schema, layout, warnings and skipped: part 3 builds those there.
- Parse failures sqlparser gives on the fixtures today (no tokenizer failures): mostly statements the TypeScript importer skips (`ALTER ... OWNER TO`, `CREATE FUNCTION`, `ALTER TYPE ... OWNER`, `CREATE DATABASE ... /*!40100 DEFAULT CHARACTER SET ...*/`, MySQL `SIGNAL` and `BEGIN` bodies): pagila 130 of 602, adventureworks 150 of 1167, sakila 7, shop-mysql 3, rds-mysql 3, supabase 3, neon 2, shop-postgresql 2, chinook and mediawiki MySQL 1 each. Part 3 should check each failing statement's kind against what TypeScript reads, so a failure never hides a table.
- Known differences from TypeScript tokens: sqlparser reads MariaDB `/*M!100100 ... */` as a comment (TypeScript as code), and a statement that starts inside a versioned comment an earlier statement ended in sees the closing `*/` as `*` and `/`. Neither changes a statement's line.
- Not passing yet, and why: the cancel check and the SQL DDL check wait for `import:sql` (D6); the override check needs `clipboard.copy`; the read-only check needs `export`.
- Left: parts 3 and 4. Part 4 (or part 3 once the SQL DDL check passes) removes `SqlImporter::is_reported` (or returns `true`) and adds the cancel and SQL DDL checks to `passing-checks.txt`.
- Decisions: D1 to D7.
- Files: this folder, `crates/dbtablesketch-core/`, `crates/dbtablesketch-core-harness/`, `Cargo.lock`, `.github/workflows/ci.yml`, `scripts/ci/exact-crate-pins.ts` and test, `packages/core-protocol/fixtures/sql-statements/`, `apps/web/src/lib/core/ts-core/import/sql/statement-lines-fixture.test.ts`.
- Pull request: #681 (draft).
- Open questions: none.
