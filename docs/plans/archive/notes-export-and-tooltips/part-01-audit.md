# Part 1: Audit

## Goal

`coverage.md`: SN-05.1 and NV-06.1 checked against the code on the branch and against the design preview, with what exists (`path:line`), what the preview does, the gap (or `none`: only a test is missing) and the part that closes it (2 for code, 3 for e2e tests). No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D2) and Handoff.
- `docs/plans/acceptance/01-canvas-editor.md` lines 679 to 684 (SN-05) and 797 to 802 (NV-06).
- The code below, by `grep -n` and line ranges.

## Known facts

- (2026-12-11, adviser) The core's exporters: `core/ts-core/export/` (`sql/`, `dbml-exporter.ts`, `json-exporter.ts`, `export-scope.ts`, tests in `export.test.ts`); the editor side: `features/import-export/export-formats.ts`, `editor-export-source.ts`; the shared export dialog: `features/canvas-ui/export-dialog/export-dialog.svelte` (both pages).
- (2026-12-11, adviser) Image export (PNG, SVG) exists (EX-06, EX-07; e2e in `apps/web/tests/e2e/export-images.spec.ts` and `design-parity-image-export.spec.ts`).
- (2026-12-11, adviser) Notes are sticky notes (SN-01 to SN-04); SN-05 says they are visual only.

## Code

No code. One row per criterion (split a criterion into rows where it lists several things), from reading the code and the preview's code:

- SN-05.1: whether a PNG and an SVG export include notes on each page (read the image export code; check the existing image tests for notes), whether SQL export (every dialect) leaves notes out, and whether DBML or JSON exports carry them (not in the criterion; note it).
- NV-06.1: every info icon in the UI (grep `info` icons from `@lucide/svelte/icons/info` and `circle-help`, tooltips from `@dbtablesketch/ui` tooltip components), one row per place: opens on hover only, on click, on keyboard (Enter or Space on focus); the shared component if one exists. Compare with the preview's info icons.
- For part 2: an exact list (file, line, the change), small enough for a mechanical session; mark anything that needs a design choice as Q1.
- Each row's Planned in: 2 for code changes and unit tests, 3 for e2e tests; under the table a "For part 2" list (smallest first, with files and lines) and a "For part 3" list (each e2e test with its title and steps, and which page: both pages where the preview has the feature), and any question for the adviser as Q1, Q2.
- Pattern to copy: `docs/plans/archive/schema-issues/coverage.md` (rows, the two lists, questions).
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/notes-export-and-tooltips`.
2. Write `coverage.md` (clean stop point: after any row).
3. Add the "For part 2" and "For part 3" lists and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#84] audit SN-05.1 and NV-06.1 against the code and the preview`), push, wait for CI.

## Done when

- `coverage.md` has a row per criterion with evidence and a Planned in for every gap, and the two lists.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
