# Part 2: Menus and panel

## Goal

The gaps from `coverage.md` closed as the design preview does them (menu items, shortcuts, disabled rules, the left panel's tabs, resize, toggle and remembered state); unit tests for the pure parts naming NV-05 and NV-01.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Both pages render the same `features/shell/menu-bar.svelte` and `left-panel.svelte`; they differ only in the commands each registers (`commands/editor-commands.ts` for the real page, `features/design-preview/preview-editor.svelte` for the preview). NV-01.1 needs only tests (part 3).
- (2026-12-11, adviser) The start page reads `?driver=` on entry and removes it with `replaceState` before acting (`apps/web/src/routes/+page.svelte`, `afterNavigate`, from DB-05.1): copy that for `?new`. `messages.newDiagramDialog` and the New diagram dialog (`isNewDiagramOpen`) live on that page.

## Code

Files: `features/shell/menu-bar.svelte`, `features/shell/left-panel.svelte`, `commands/command-registry.ts`, `commands/editor-commands.ts`, a new `commands/command-registry.test.ts` (or beside the registry's tests), `features/shell/diagram-editor.svelte` (File > New's dependency), `apps/web/src/routes/+page.svelte`.

Do `coverage.md` "For part 2" items 1 to 4 exactly as written there, then item 5 as D4 decides:

- Item 5 (D4): `file.new` first in the real page's commands (no `isAvailable`, shortcut none unless the preview's item shows one: copy the preview's label and shortcut text), running `startNewDiagram()`: `goto` the list page with `?new` (through `resolve`, as `closeDiagram` reaches the list). On the list page, in the same `afterNavigate` "enter" handler, after the driver link check: if `?new` is present, remove it with `replaceState` and open the New diagram dialog (`isNewDiagramOpen = true`); do not reopen the last diagram in that case. Client navigation from the editor is not "enter": read `?new` in an `$effect` on `page.url` (or in `afterNavigate` for every type) so it works from File > New; keep the driver link on "enter" only.
- A unit test for the new rule only if a pure helper is added (for example `shouldOpenNewDiagramDialog(url)`), titled `NV-05.1 ...`.
- Fill Result in `coverage.md` for the rows closed.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/commands src/lib/features/shell`, `bun run check`. CI's parity shards cover the menus' look on both pages: the real menus must match the preview's except File > New's action and Select all (D5).

## Steps

1. `git pull` on `feat/menu-bar-and-left-panel`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#98] ...` or `test:[#98] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
