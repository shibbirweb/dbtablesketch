# Part 1: Import requests, jobs and JSON import

## Goal

The Rust core answers `import.parse`, `import.apply` and `import.discard` as the TypeScript core does, runs parsing as a job with `progress` events that `cancel` (and `new`, `open`, `close`) can stop, refuses inputs over 10 MB with `too_large`, and has an importer registry with the JSON (`dbtablesketch`) importer; the import code is behind an `import` cargo feature (on by default); the import checks the JSON importer can reach pass natively and join `passing-checks.txt`.

## Read first

- `README.md` (rules, D1 to D3) and the Handoff.
- `docs/plans/09-core-interface.md` lines 379 to 421 (Import: requests, results, the details on detection, dialect, `too_large`, warnings and `skipped`, jobs, `progress`, `cancel`, read-only, `objects.paste` for apply, placement, `open` of SQL).
- `apps/web/src/lib/core/ts-core/requests/import-requests.ts` (171 lines), `core-job.ts` (95), `import/importer.ts` (41), `import/index.ts` (21), `import/json-importer.ts` (45), `import/parse-import.ts` (78); `clipboard.ts` only for the payload shape `import.apply` pastes.
- `packages/core-protocol/conformance/checks/import-export-checks.ts`: the checks that require `import.parse` and `import:dbtablesketch` or `cancel` (lines 130 to 260; grep `requires`).
- `crates/dbtablesketch-core/Cargo.toml`, `src/core.rs` (the request registry and `CoreEnvironment`), `src/session/mod.rs`, `src/operations/paste_operations.rs` and `src/clipboard.rs` (part 5 of the editing plan: `objects.paste`, which `import.apply` goes through), `crates/dbtablesketch-core-harness/src/main.rs` (the loop that reads standard input).

## Known facts

- (2026-12-12, adviser) Jobs are the hard part of this part. The TypeScript core is asynchronous: a parse yields about every 20 ms (`job.reportWhenDue`), so a `cancel` or `open` message can arrive while it runs. The Rust core is a synchronous `handle_message`. Recommended design: a running job is state on the core, advanced in slices by a `run_pending_work(&mut self, environment) -> Vec<Value>` call that does up to about 20 ms of work (the caller's clock through `CoreEnvironment`) and returns the `progress` event and, when done, the response; the harness reads standard input without blocking (or with a short timeout), calls `run_pending_work` while a job is pending, and hands any message that arrives to `handle_message`, which may cancel the job. The WASM wrapper in CR-04 will drive the same call from the worker's event loop. Record the design you choose; the conformance check that cancels a parse must pass with it.
- (2026-12-12, adviser) The first `progress` event (with `job_id`) comes before any parsing; then one about every 20 ms; then one with `done` equal to `total`. `cancel` of a finished or unknown job fails with `not_found`; a cancelled parse fails with `cancelled`.
- (2026-12-12, adviser) `import.apply` goes through `objects.paste`: Keep both renames clashing tables with `_copy`; Override deletes the clashing tables in the same undo step; without `position` the block goes right of everything, level with its top, or at (80, 80) in an empty diagram. `import.parse` works on a read-only document; `import.apply` refuses it with `unsupported`.
- (2026-12-12, adviser) The `import` cargo feature: the import requests, the registry and every importer compile only with it; without it `hello` reports no `import*` capability and `import.parse` answers `unsupported`. Add `cargo build -p dbtablesketch-core --no-default-features --locked` (and the WebAssembly build without it) to the Ubuntu `rust` job's checks so both builds stay compiling.

## Code

Files: `crates/dbtablesketch-core/Cargo.toml` (`[features] default = ["import"]`, `import = []`), `src/import/` (`mod.rs` with the `Importer` trait and registry, `json_importer.rs`, `parse_import.rs`, `import_requests.rs` with `IMPORT_REQUESTS` chained into the registry under the feature), `src/jobs.rs` (or `src/session/jobs.rs`: the job state, `run_pending_work`, `cancel`), `src/core.rs`, `crates/dbtablesketch-core-harness/src/main.rs` (the non-blocking loop), `.github/workflows/ci.yml` (the no-default-features build), `crates/dbtablesketch-core-harness/passing-checks.txt`, unit tests next to the code, this plan's README.

1. The importer registry and the JSON importer (detection: our JSON first, then SQL in part 2).
2. `import.parse` (stats, warnings, `skipped`, conflicts, the dialect rules), `import.apply` through `objects.paste` with `on_conflict` and placement, `import.discard`; the 10 MB `too_large` check before parsing.
3. Jobs with `progress` and `cancel`, and `new`, `open`, `close` cancelling a running parse.
4. The `import` feature and the CI build without it.
5. Capabilities: `import.parse`, `import.apply`, `import.discard`, `cancel` (if not already), `import:dbtablesketch`. Run the harness test; add newly passing checks to `passing-checks.txt` (sorted); none listed may fail.
6. Local checks as in the README rules, plus `cargo build -p dbtablesketch-core --no-default-features --locked`.

## Steps

1. `git pull` on `feat/rust-core-import`.
2. Follow the Code section.
3. Commit (`feat:[#252] ...`, `ci:[#252] ...` for the workflow) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the JSON import and job checks pass natively in CI, the core builds without the `import` feature in CI, `passing-checks.txt` has grown and lost nothing, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock`, `.github/workflows/ci.yml` and this plan folder.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (the importer trait, how a job runs and how the SQL importer will report progress, the count of passing checks).
