# Part 8: code mode

## Goal

A new `docs/plans/acceptance/04-code-mode.md` has numbered, testable Phase 2 criteria for CM-01 to CM-12, from `05-code-mode.md`, D15 and spike #308's findings, with `Later:` lines and status rows; D15's open recommendations are decided.

## Read first

- `README.md` (rules, D1 to D5, and the Decisions earlier parts added) and the Handoff.
- `docs/plans/acceptance/README.md` lines 95 to 110 (the status line) and the status table rows of the file you write in.
- `docs/plans/03-feature-scope.md` lines 13 to 37 (modes) and 116 to 139 (Phase 2).
- `docs/plans/05-code-mode.md` (all of it, 122 lines).
- `docs/plans/04-decisions.md` D15 (lines 474 to 488) and D11 (grep `The DBML parser lives where code mode`).
- Spike #308's findings: the adviser names the file in Known facts before this part starts (`docs/plans/archive/dbml-rs-spike/findings.md` once folded).
- `crates/dbtablesketch-core/src/dbml/` file list (the core already writes DBML: `write_dbml.rs`).
- Part 2's Decisions in README (IM-09 shares the DBML parser).

## Known facts

- (2026-12-19, adviser) Filled in by the adviser before this part starts: the spike's recommendation (use `dbml-rs` or write our own lossless parser) and its measured gaps.
- (2026-12-19, adviser) Phase 2 DBML coverage (`03-feature-scope.md`): tables, columns, indexes, checks, refs with names, optional sides and delete and update actions, enums, notes, sticky notes, groups, records, schemas. Phase 5 items in `05-code-mode.md` get `Later:` lines.
- (2026-12-19, adviser) Lossless sync is the hard part: a canvas edit rewrites only the changed DBML node and keeps comments and formatting elsewhere (CM-04); a test edits a column on the canvas and compares the DBML text byte for byte except the changed line.
- (2026-12-19, adviser) CM-11 shareable link with the DBML in the URL relates to PG-04's `#dbml=` (part 6): point to it.

## Code

Files: new `docs/plans/acceptance/04-code-mode.md`, `acceptance/README.md`, `04-decisions.md` (D15 decided), `05-code-mode.md` (Status and the parser), this plan's README.

1. The new file's header; CM-01 to CM-12 in ID order, each about 2 to 6 criteria: Rust core tests on DBML fixtures (round trip, lossless edits, errors with line and column), Vitest for the editor's helpers, Playwright for split view, the switch, live sync both ways, jump to code, format, import fill, `.dbml` export, the URL link and the line labels.
2. Budgets: say how code mode keeps PF-01 and the WASM size budgets (CR-04.10) passing, and where the parser lives (`core.wasm` or `import.wasm`) from the spike.
3. Status rows and counts; Decisions; checks from the Rules.

## Steps

1. `git pull` on `docs/phase-2-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#842] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the new file has CM-01 to CM-12 with unticked, numbered criteria and D15 is decided, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs (and the roadmap files if the part added a feature ID).
- Tick this part in README Status and rewrite README Handoff (criteria added, by ID, and the count).
