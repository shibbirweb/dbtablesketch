# Part 8: code mode

## Goal

A new `docs/plans/acceptance/04-code-mode.md` has numbered, testable Phase 2 criteria for CM-01 to CM-12, from `05-code-mode.md`, D15 and spike #308's findings, with `Later:` lines and status rows; D15's open recommendations are decided.

## Read first

- `README.md` (rules, D1 to D5, and the Decisions earlier parts added) and the Handoff.
- `docs/plans/acceptance/README.md` lines 95 to 110 (the status line) and the status table rows of the file you write in.
- `docs/plans/03-feature-scope.md` lines 13 to 37 (modes) and 116 to 139 (Phase 2).
- `docs/plans/05-code-mode.md` (all of it, 122 lines).
- `docs/plans/04-decisions.md` D15 (lines 474 to 488) and D11 (grep `The DBML parser lives where code mode`).
- `docs/plans/archive/dbml-rs-spike/findings.md`: the Coverage table (the 53 Phase 2 constructs, one fixture each) and the Recommendation section (the parser's layers, where it lives, Work for code mode).
- `crates/dbtablesketch-core/src/dbml/` file list (the core already writes DBML: `write_dbml.rs`).
- Part 2's Decisions in README (IM-09 shares the DBML parser).

## Known facts

- (2026-12-19, adviser) Spike #308 is done and folded (#855): D15 now decides our own lossless DBML parser in `dbtablesketch-core` on `logos` and `rowan`, in `core.wasm`, with `dbml-rs` and `@dbml/core` as references only (`04-decisions.md` D15, `05-code-mode.md` Libraries). So D15's parser is decided; this part decides what is still open (the editor's details, the budgets) and writes the criteria.
- (2026-12-19, adviser) From the spike's Work for code mode, each a criterion or a few: the lexer and lossless tree with error recovery at block boundaries, and a round-trip test that the tree's text equals the source for every fixture (the spike's 56 fixtures, copied into the core's tests); the typed AST and model mapping for every Phase 2 construct with ids matched by qualified name, so positions and canvas-only data survive a re-parse; the DBML checks as validation rules with user-word messages and text ranges, never a panic (CM-05); canvas edits as minimal text edits with comments attached to their node and the block's indentation (CM-04), new text written by `write_dbml.rs`; a speed test of a full re-parse and mapping of 2,000 generated tables in the WebAssembly build, budget set from CI (the spike's 19.62 ms for tokens and tree is the floor); the `core.wasm` size budget reset once, by its rule, in the pull request that adds the parser (CR-04.10).
- (2026-12-19, adviser) Part 2 decided IM-09 (DBML import) reads everything code mode reads and the model holds (its D14), so the CM parser criteria cover both; CO-20 (part 1) points to code mode for DBML `check:` and `checks { }`.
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
