# Part 7: version history and panels

## Goal

`docs/plans/acceptance/02-diagrams-and-storage.md` has numbered, testable Phase 2 criteria for VH-01 to VH-06 and VH-08, and `01-canvas-editor.md` has NV-04 (right panel) and NV-08 (help docs search and diagram switching), with `Later:` lines and status rows.

## Read first

- `README.md` (rules, D1 to D5, and the Decisions earlier parts added) and the Handoff.
- `docs/plans/acceptance/README.md` lines 95 to 110 (the status line) and the status table rows of the file you write in.
- `docs/plans/03-feature-scope.md` lines 13 to 37 (modes) and 116 to 139 (Phase 2).
- `docs/plans/02-feature-inventory.md` lines 388 to 399 (version history), 203 to 224 (panels: NV-04, NV-08).
- `docs/plans/04-decisions.md` D20 (grep `Version history for static mode stays with VH`) and D7 (diagram storage).
- `docs/plans/acceptance/07-platform.md`: the criteria lines of `## SV-06` (revisions are stored on every save: tagged versions sit on top of them).
- `docs/plans/06-data-model.md`: grep `version`, `revision`.
- The design preview: grep `history`, `right panel` in `apps/web/src/lib/features/design-preview/` (whether the preview has a right panel or a history UI yet).

## Known facts

- (2026-12-19, adviser) Modes: static mode keeps local snapshots in browser storage; server mode keeps tagged versions on the server (on top of SV-06's revisions), shared with the team later (`Later:` Phase 3). Decide what a version is (recommended: a named, noted copy of a saved document, never pruned, separate from autosave revisions) and record it in `06-data-model.md`.
- (2026-12-19, adviser) VH-05 canvas diff mode and VH-08 side-by-side compare: a core diff of two documents (tables, columns, indexes, relationships added, changed, removed, and renames by id) proven on fixtures in the core; the canvas colors added, changed and removed; VH-08's list view. VH-09 (generate a migration) is later: a `Later:` line.
- (2026-12-19, adviser) VH-06: public diagrams show version names and dates and hide authors and notes (follows SH-01, part 5).
- (2026-12-19, adviser) NV-04 right panel: Phase 2 holds version history only; discussions, proposals and AI chat are `Later:` (Phase 3 and 4). NV-08: help docs search (decide: the in-app help searches the user docs index, which waits for 1.0.0; recommended: a `Later:` line for docs search at 1.0.0 and only diagram switching now) and quick switching between diagrams (server mode's recent diagrams from the editor; static mode's local list).
- (2026-12-19, adviser) Every new screen goes to the design preview first (Rules).

## Code

Files: `docs/plans/acceptance/02-diagrams-and-storage.md` (VH), `01-canvas-editor.md` (NV-04, NV-08), `acceptance/README.md`, `06-data-model.md`, this plan's README.

1. VH sections in ID order in the file's area order; NV sections in the NV block.
2. Each feature about 2 to 6 criteria.
3. Status rows and counts; Decisions; checks from the Rules.

## Steps

1. `git pull` on `docs/phase-2-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#842] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the files have the nine features with unticked, numbered criteria and their Later lines, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs (and the roadmap files if the part added a feature ID).
- Tick this part in README Status and rewrite README Handoff (criteria added, by ID, and the count).
