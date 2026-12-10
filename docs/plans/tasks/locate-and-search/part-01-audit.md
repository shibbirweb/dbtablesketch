# Part 1: Audit

## Goal

`coverage.md`: CV-08.1, CV-08.2 and NV-07.1 checked against the code on the branch and against the design preview, with what exists (`path:line`), what the preview does, the gap (or `none`: only a test is missing) and the part that closes it (2 for code, 3 for e2e tests). No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D2) and Handoff.
- `docs/plans/acceptance/01-canvas-editor.md` lines 64 to 70 (CV-08) and 803 to 808 (NV-07).
- The code below, by `grep -n` and line ranges.

## Known facts

- (2026-12-11, adviser) `locateTable(tableId)` in the real editor: `features/shell/diagram-editor.svelte:864`, called from the Issues panel (`:1162`, `:1165`) and elsewhere; the inspector has its own (`features/inspector/inspector-panel.svelte:45`); group settings name a locate button (`features/canvas-ui/group-settings.svelte:108`).
- (2026-12-11, adviser) `Mod+F` is registered as a command (`commands/editor-commands.ts:352`) and on the preview (`features/design-preview/preview-editor.svelte:489`); the shortcuts sheet calls it "Search tables" (`i18n/en.ts:875`).
- (2026-12-11, adviser) NV-07.2 is done: typing in the Tables list search dims non-matching tables on the canvas. The command palette (NV-03, Ctrl/Cmd+K) exists; its locate joins in Phase 2 (CV-08.1).
- (2026-12-11, adviser) Highlight and pulse words appear in `features/canvas/canvas-state.svelte.ts`, `canvas-view.svelte`, `nodes/table-node.svelte` and `flow-elements.ts` (check what they are: selection, search dimming or a locate pulse).

## Code

No code. One row per criterion (split a criterion into rows where it lists several things), from reading the code and the preview's code:

- CV-08.1: what locating does today on each page from each source (Tables list, search, Issues panel): centers? selects? any pulse, its length and look; what the preview does (it wins).
- CV-08.2: whether the app reads `prefers-reduced-motion` anywhere (grep `reduced-motion`, `matchMedia`) and what the preview does under it.
- NV-07.1: what Mod+F opens on each page (the Tables list search field? a dialog?), whether matching is fuzzy (typos, out-of-order letters) or substring, whether columns are searched, and whether choosing a result locates. Compare with the preview.
- Each row's Planned in: 2 for code changes and unit tests, 3 for e2e tests; under the table a "For part 2" list (smallest first, with files and lines) and a "For part 3" list (each e2e test with its title and steps, and which page: both pages where the preview has the feature), and any question for the adviser as Q1, Q2.
- Pattern to copy: `docs/plans/archive/schema-issues/coverage.md` (rows, the two lists, questions).
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/locate-and-search`.
2. Write `coverage.md` (clean stop point: after any row).
3. Add the "For part 2" and "For part 3" lists and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#8] audit CV-08.1, CV-08.2 and NV-07.1 against the code and the preview`), push, wait for CI.

## Done when

- `coverage.md` has a row per criterion with evidence and a Planned in for every gap, and the two lists.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
