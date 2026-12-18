# Part 4: docs site (data dictionary)

## Goal

`docs/plans/acceptance/03-import-export.md` has numbered, testable Phase 2 criteria for DC-01 to DC-07, and `01-canvas-editor.md` has CO-16 (copy a link to a column), with `Later:` lines and status rows.

## Read first

- `README.md` (rules, D1 to D5, and the Decisions earlier parts added) and the Handoff.
- `docs/plans/acceptance/README.md` lines 95 to 110 (the status line) and the status table rows of the file you write in.
- `docs/plans/03-feature-scope.md` lines 13 to 37 (modes) and 116 to 139 (Phase 2).
- `docs/plans/02-feature-inventory.md` lines 378 to 387 (docs), 95 (CO-16), 400 to 407 (sharing: DC-06's public docs follow SH-01).
- `docs/plans/11-ui-architecture.md`: grep `docs`, `Docs`, `routes` (where the docs view lives in each build).
- `docs/plans/04-decisions.md` D3 (grep `PDF`) and D10 (static and server mode).
- Part 3's Decisions in README (EX-09 and DC-05).

## Known facts

- (2026-12-19, adviser) Modes: static mode has a local docs view only (no shareable site); server mode serves a read-only docs site per diagram that follows the diagram's visibility (SH-01, part 5) and can be embedded when public (DC-06, SH-03). Decide the routes (recommended: `/d/<id>/docs` and `/d/<id>/docs/<table>` in both builds, signed-out access only for public diagrams in server mode) and record them in `11-ui-architecture.md`.
- (2026-12-19, adviser) "Always in sync": the docs view reads the current saved document (server) or the open document (static); a test edits a column and sees it in the docs view after the save.
- (2026-12-19, adviser) DC-05 PDF is rendered in the browser (D3); criteria a test can check: page count for a fixture, one section per table, the text of a column row (read with a PDF text extractor in Vitest), file name.
- (2026-12-19, adviser) DC-03 search: Ctrl/Cmd+K inside the docs view, tables and columns, foreign keys link to the referenced table's page. DC-04 and CO-16: a column's anchor link (`#column-<name>`, decide) copied from the docs view and from the canvas's column menu; opening it scrolls to and highlights the column.
- (2026-12-19, adviser) The docs view is a new screen: the design preview gets it first for the owner's look (Rules).

## Code

Files: `docs/plans/acceptance/03-import-export.md`, `01-canvas-editor.md` (CO-16), `acceptance/README.md`, `11-ui-architecture.md` (routes), this plan's README.

1. DC sections in ID order in the file's area order (after EX, before TL, or as the file's order says); CO-16 in the CO block.
2. Each feature about 2 to 6 criteria; DC-06's private docs follow SH-01; `Later:` teams' permissions (Phase 3, TM).
3. Status rows and counts; Decisions; checks from the Rules.

## Steps

1. `git pull` on `docs/phase-2-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#842] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the files have DC-01 to DC-07 and CO-16 with unticked, numbered criteria, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs (and the roadmap files if the part added a feature ID).
- Tick this part in README Status and rewrite README Handoff (criteria added, by ID, and the count).
