# Part 2: Reach and regions

## Goal

TH-04.1 and TH-04.5: every action reachable by keyboard with visible focus, no trap, Escape to the canvas region, F6 and Shift+F6 cycling the regions, with tests naming them.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1's audit: unnamed, ringless Tab stops on group and note node wrappers; no F6, no Escape to the canvas region, the canvas help text never read; no keyboard way to open an existing relationship on the real page. D5: the keyboard behavior goes on both pages through shared helpers (invisible accessibility changes, the preview's look unchanged); D6: a relationship is reached through its column's "Edit link to ..."; D8: Alt+ArrowLeft and Alt+ArrowRight narrow and widen the selected table one grid step, Alt+Shift+ArrowRight fits it, one undo step per run, on both pages.
- (2026-12-11, adviser) `develop` is merged in (`22364fd`), with #591 (PF-01): line numbers in `features/canvas/` moved; re-find them with `grep -n`. Commands and key matching: `commands/editor-commands.ts`, `commands/shortcuts.ts` (`shortcutMatch`, key matches before code matches, NV-09.2); the preview's keys: `features/design-preview/preview-editor.svelte` `handleShortcut`.

## Code

Files: as `coverage.md` "For part 2" names them: `features/canvas/flow-elements.ts` and its test, `features/shell/region-cycle.ts` and `features/shell/focus-outside-region.ts` (new, with Vitest tests), the five regions' components on both pages, `commands/editor-commands.ts`, `preview-editor.svelte`, `features/tables-panel/column-row.svelte`, the table width keys (D8), `apps/web/tests/e2e/keyboard-reach-and-regions.spec.ts` (new), `coverage.md`.

1. Items 1 to 7 of `coverage.md` "For part 2" in order, item 5 as D8 says; one commit per item or two small items together, so a failed CI run points at one.
2. The preview's look must not change: the regions' focus rings show only on `focus-visible`; the parity shards must stay green.
3. New keys (F6, Shift+F6, Alt+arrows) are registry commands on the real page with their shortcuts listed in the shortcuts sheet, and the same keys in the preview's `handleShortcut`.
4. Item 6: list right-click items without a keyboard way in Handoff (do not build them all; part 3 or a follow-up picks them up).
5. Fill Result in `coverage.md` for the rows closed; read the commit's own checks before writing that CI is green.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/shell src/lib/features/canvas src/lib/commands`, `bun run check`.

## Steps

1. `git pull` on `feat/keyboard-and-screen-readers`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#262] ...` or `test:[#262] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
