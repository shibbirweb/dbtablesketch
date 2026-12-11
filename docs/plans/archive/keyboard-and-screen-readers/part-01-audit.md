# Part 1: Audit

## Goal

`coverage.md`: TH-04.1 to TH-04.5 checked against the code on the branch and the design preview on both pages, with what exists (`path:line`), what the preview does, the gap (or `none`: only a test is missing) and the part that closes it (2 reach and regions, 3 canvas keys, 4 names and announcements, 5 axe). No code changes.

## Read first

- `README.md` (rules, the `coverage.md` format, D3) and Handoff.
- `docs/plans/acceptance/07-platform.md` lines 74 to 82 (TH-04).
- `docs/plans/11-ui-architecture.md` (grep `focus`, `F6`, `announce`, `aria`, `keyboard`).
- The code below, by `grep -n` and line ranges.

## Known facts

- (2026-12-11, adviser) Nudge exists (SE-11: arrow keys move selected tables; find its step sizes and undo grouping). The preview's table card is `role="button"` named by its content (`editor-design-preview.spec.ts:129`); the real card's header and rows are `aria-hidden` except the comment icons (NV-06, D6). The `InfoTooltip` (`components/info-tooltip.svelte`) is reachable by Tab.
- (2026-12-11, adviser) axe runs in several e2e specs (`app-shell.spec.ts`, `theme-light-and-dark.spec.ts`, `diagram-list.spec.ts`, `editor-design-preview.spec.ts`, `new-and-copy.spec.ts`, the saving and import and export specs); TH-01.2 left these dialogs checked only in light: Leave without saving, a read-only tab, Link column, Diagram settings. TH-01.2 also left field and card outlines (WCAG 1.4.11) to this task (theme D4).
- (2026-12-11, adviser) Keyboard shortcuts and scopes: `commands/shortcuts.ts`, `commands/editor-commands.ts` (NV-09 done); the menu bar and left panel (NV-05, NV-01 done) are keyboard operable through Bits UI.

## Code

No code. One row per item, on both pages, from reading the code and the preview's code:

- TH-04.1: each screen (the list, the editor) and each dialog and menu: can every action be reached by keyboard (Tab, arrows in menus, Enter, Escape), is focus visible (a ring on `focus-visible`)? List actions only a pointer can do today (for example drawing a line, resizing a table, the lasso) and what keyboard path the preview offers for each (the preview wins; where it has none, recommend one or a reword).
- TH-04.2: Tab between tables on the canvas (order, panning to ones out of view), arrows one grid step and Shift larger as one undo step per run (SE-11's nudge), Enter opening the table in the inspector.
- TH-04.3: each canvas object kind's accessible name (tables, lines, groups, notes) against "Table users, 6 columns, 2 relationships"; which actions announce (a live region: grep `aria-live`), against "Column email added".
- TH-04.4: which screens and dialogs axe runs on today (every rule? both themes?), which are missing.
- TH-04.5: Escape from the canvas, the next Tab leaving it, F6 and Shift+F6 cycling the top bar, panels, canvas and status bar; any focus trap.
- Field and card outlines at 3:1 (WCAG 1.4.11, from theme D4): which fields would change; recommend in or out of this task.
- Under the table: "For part 2" to "For part 5" lists (files, lines, changes and tests, smallest first), and questions as Q1, Q2 with a recommended option each.
- Pattern to copy: `docs/plans/archive/schema-issues/coverage.md`.
- Local checks: `bun scripts/ci/no-em-dash.ts`.

## Steps

1. `git pull` on `feat/keyboard-and-screen-readers`.
2. Write `coverage.md` (clean stop point: after any criterion).
3. Add the four lists and any questions.
4. Tick this part in Status, rewrite Handoff, commit (`docs:[#262] audit TH-04 against the code and the preview`), push, wait for CI.

## Done when

- `coverage.md` covers TH-04.1 to TH-04.5 with evidence and a Planned in for every gap, and the four lists.
- CI passes on the head commit.

## Review before ending

- Re-open two `path:line` references from the rows and confirm them.
- Tick this part in README Status and rewrite README Handoff.
