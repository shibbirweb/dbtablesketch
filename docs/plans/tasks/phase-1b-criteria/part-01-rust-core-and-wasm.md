# Part 1: CR-03 and CR-04

## Goal

`docs/plans/acceptance/07-platform.md` has `## CR-03 Rust core crate` and `## CR-04 Core compiled to WASM` with numbered, testable Phase 1b criteria, placed after CR-02 in ID order, built from D3, D4, D10, D11 and the two spikes' recommendations.

## Read first

- `README.md` (rules, D1 to D4) and the Handoff.
- `docs/plans/acceptance/README.md` lines 1 to 95 (format, IDs, Definition of Done) and `docs/plans/acceptance/07-platform.md` lines 1 to 40 (CR-01, CR-02, CR-05, CR-06: the style to match; CR-05.2 already says the suite passes against the WASM core in Phase 1b).
- `docs/plans/02-feature-inventory.md` lines 610 to 620 (CR-01 to CR-06).
- `docs/plans/04-decisions.md`: D3 (lines 47 to 90, the SQL DDL parsing row and the spike #306 paragraph), D4, and the D10 and D11 WASM lines (grep `wasm-release`, `Confirmed by spike #307`, `WASM under 2 MB gzip`).
- `docs/plans/archive/sqlparser-coverage/findings.md`, only `## Recommendation (part 3)`; `docs/plans/archive/wasm-bundle-size/findings.md`, only `## Budgets (part 3)` and `## Recommendation (part 3)`.
- `docs/plans/09-core-interface.md`: `## Rules`, `## Pieces`, `## Temporary TypeScript core`, `## Conformance tests` (grep the headings for line numbers).
- `docs/plans/10-architecture.md` lines 140 to 210 (the crates and `crates/dbtablesketch-wasm/`).
- `performance-budgets.json`, only the `$comment` and the `import` and `bundle` blocks.

## Known facts

- (2026-12-12, adviser) The Rust core today is one 25-line `crates/dbtablesketch-core/src/lib.rs`; the TypeScript core in `apps/web/src/lib/core/ts-core/` does everything the Phase 1 UI uses (CR-02.1) and is the reference the Rust core must equal, through the conformance suite (CR-05) and the 13 SQL fixtures in `apps/web/src/lib/core/ts-core/import/sql/fixtures/`.
- (2026-12-12, adviser) From the spikes: SQL import is sqlparser-rs, pinned exactly, behind our own statement splitter and AST reader with a token pre-pass for `AS IDENTITY (SEQUENCE NAME ...)`; `[profile.wasm-release]`, no `wasm-opt`, sqlparser `std` only; `core.wasm` at startup and `import.wasm` prefetched when idle, in its own instance; a stack overflow (`RangeError`) or trap in `import.wasm` fails the statement and a fresh instance serves the next import; the 1 MiB import timed in Chrome in CI; a `wasm` block in `performance-budgets.json` (`coreGzipBytes`, `importGzipBytes`, `totalGzipBytes` never above 2,000,000) set from the first real build plus about 10%.
- (2026-12-12, adviser) `dbtablesketch-core` is the domain and never imports `axum` or `sqlx` (AGENTS.md, Architecture); a test or a `cargo tree` check can prove it.
- (2026-12-12, adviser) D14: the TypeScript core is temporary and is replaced by the WASM core behind the same interface. Whether it is deleted in Phase 1b or kept as a test reference is for this part to decide (recommended: keep it only as the reference the conformance suite and the fixture comparisons run against, out of the app bundle; the app runs the WASM core only).

## Code

Files: `docs/plans/acceptance/07-platform.md`; if a plan doc needs a line to match a decision taken here, that doc (`09-core-interface.md`, `10-architecture.md` or `04-decisions.md`); this plan's README (Status, Decisions, Handoff).

1. `## CR-03 Rust core crate`, `Phase 1b.` with a plan link (`09-core-interface.md`, `10-architecture.md`, D3, D4), then criteria covering, each as its own item:
   - the model types read and write every file format fixture (`packages/file-format/fixtures/valid/`) and round trip them equal as JSON values; the upgrade steps of CR-06 work on the version 0 fixture;
   - every Phase 1 operation and its undo give the same document as the TypeScript core (the conformance suite, CR-05, run against the native Rust core in `cargo test` or through a test harness);
   - validation gives the same issue codes as the TypeScript core on the issue fixtures (EX-12);
   - SQL import reads the 13 SQL fixtures with the catalog counts the TypeScript tests hold (tables, columns, relationships, indexes), with the identity pre-pass, and passes over statements a diagram does not need with a warning, never failing the whole file;
   - SQL export writes byte for byte what the TypeScript core writes for each dialect on the fixtures; the other export formats likewise where the TypeScript core has them (JSON, DBML);
   - search and auto layout answer as the TypeScript core does (same results; layout within the PF-03.1 budget natively);
   - the crate has no I/O and depends on neither `axum` nor `sqlx` (checked in CI);
   - sqlparser is pinned exactly and its upgrade runs the 13 fixtures (a test that fails on a changed count).
2. `## CR-04 Core compiled to WASM`, `Phase 1b.` with a plan link (D10, D11, `09-core-interface.md`), then criteria covering:
   - `crates/dbtablesketch-wasm` builds `core.wasm` and `import.wasm` with `[profile.wasm-release]` in CI, and the app loads them by relative URL with `instantiateStreaming`;
   - the app's worker runs the WASM core for every request the UI uses; the conformance suite passes against it in CI (point to CR-05.2 rather than repeating it, or reword: say which);
   - `import.wasm` is fetched and compiled when the editor is idle; an import started before it is ready waits for it and still succeeds;
   - a statement that overflows the stack in `import.wasm` (a test with 100,000 `1 + ` terms) is reported as a failed statement and the next import succeeds without reloading the page, and the open diagram is unchanged;
   - the 1 MiB PostgreSQL import (PF-03.1) stays within its budget with the WASM core in Chrome in CI, and the main thread never blocks over 50 ms (CR-02.2's rule, now for WASM);
   - the `wasm` block in `performance-budgets.json` exists and `scripts/bundle-size.ts` fails the `js` job over it; both modules together never above 2,000,000 bytes gzip;
   - the memory panel (PF-02) shows `wasm_memory_bytes` from the WASM core;
   - the TypeScript core is no longer in the app bundle (per your decision on Known facts' last point; record it as a Decision).
3. Keep each criterion one sentence or two, in the style of CR-02. Where a criterion repeats an existing one (CR-02.2, CR-05.2, PF-03.1), say which and do not duplicate it; a reworded existing criterion is unticked, per the acceptance README.
4. Checks: `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `docs/phase-1b-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#650] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `07-platform.md` has CR-03 and CR-04 with unticked, numbered criteria covering the points in Code, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs (this folder, `docs/plans/acceptance/07-platform.md`, and any plan doc named in Code).

- Tick this part in README Status and rewrite README Handoff (criteria added, by ID).
