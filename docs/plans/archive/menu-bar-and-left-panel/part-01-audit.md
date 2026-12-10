# Part 1: Audit

## Goal

`coverage.md`: NV-05.1, NV-05.2 and NV-01.1 checked against the code on the branch and against the design preview, with what exists (`path:line`), what the preview does, the gap (or `none`: only a test is missing) and the part that closes it (2 for code, 3 for e2e tests). No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D2) and Handoff.
- `docs/plans/acceptance/01-canvas-editor.md` lines 769 to 775 (NV-01) and 790 to 796 (NV-05).
- The code below, by `grep -n` and line ranges.

## Known facts

- (2026-12-11, adviser) The real editor's menu bar: `features/shell/menu-bar.svelte`; the left panel: `features/shell/left-panel.svelte`; the top bar: `editor-top-bar.svelte`; commands and their shortcuts: `commands/editor-commands.ts` (each command has a `shortcut`, for example `Mod+F` at `:352`).
- (2026-12-11, adviser) The design preview has its own menu bar and panels in `features/design-preview/preview-editor.svelte` (and files beside it); the preview wins where they differ.
- (2026-12-11, adviser) The memory panel task added View > Memory and performance (a checked item remembered with the layout), so the View menu already holds remembered state.

## Code

No code. One row per criterion (split a criterion into rows where it lists several things), from reading the code and the preview's code:

- NV-05.1: one row per menu (File, Edit, View, Help) listing each item the criterion names and whether it exists on the real page and on the preview; items the preview has that the criterion does not name; items the criterion names that the preview lacks (the preview wins: write it for the adviser).
- NV-05.2: for each item, whether it shows its shortcut and how disabled is decided (no selection, nothing to undo, read-only file); which items are never disabled although they should be.
- NV-01.1: the left panel's tabs (Tables, Inspector), resize (handle, min and max), the Ctrl/Cmd+Shift+\ toggle (does it work on the US layout; NV-09 covers other layouts), and where width and open state are remembered (localStorage key, the layout settings).
- Write the existing e2e tests that already cover pieces (grep `menu` and `left panel` in `apps/web/tests/e2e/`), so part 3 adds only what is missing.
- Each row's Planned in: 2 for code changes and unit tests, 3 for e2e tests; under the table a "For part 2" list (smallest first, with files and lines) and a "For part 3" list (each e2e test with its title and steps, and which page: both pages where the preview has the feature), and any question for the adviser as Q1, Q2.
- Pattern to copy: `docs/plans/archive/schema-issues/coverage.md` (rows, the two lists, questions).
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/menu-bar-and-left-panel`.
2. Write `coverage.md` (clean stop point: after any row).
3. Add the "For part 2" and "For part 3" lists and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#98] audit NV-05.1, NV-05.2 and NV-01.1 against the code and the preview`), push, wait for CI.

## Done when

- `coverage.md` has a row per criterion with evidence and a Planned in for every gap, and the two lists.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
