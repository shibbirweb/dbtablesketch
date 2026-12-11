# Part 2: Matching and unit tests

## Goal

`shortcuts.ts` matching as `11-ui-architecture.md` decides (and the adviser's answers in Decisions), with unit tests naming NV-09.2 that feed each layout's recorded events for every shortcut group.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1 measured the real page's matcher on every layout and found X1 (DE Ctrl/Cmd+Y undoes), X2 (FR Ctrl/Cmd+Q selects all), X4 (FR Alt + printed M), X6 (DE Ctrl/Cmd+- opens the shortcuts sheet), X7 (UK printed `\`), X8 (DE Ctrl/Cmd+Shift+# matches two commands), X9 (DE has no panel toggle). A throwaway prototype of the four changes below passed every case of `coverage.md`'s table.
- (2026-12-11, adviser) D4: the real page only; D5: on DE the printed `'` wins and the panel toggles with Ctrl/Cmd+Shift+<; D6: FR macOS Option keeps the code rule.

## Code

Files: `apps/web/src/lib/commands/shortcuts.ts`, `shortcuts.test.ts`, `command-registry.ts`, `command-registry.test.ts`, `coverage.md`.

1. `coverage.md` "For part 2" steps 1 to 4 exactly as written there (two codes for `\`; the code fallback only when the layout cannot type the key; Alt matching on key or code; key matches win over code matches through `shortcutMatch` and `CommandRegistry.runShortcut`).
2. One test per row of its table, titled `NV-09.2 <layout> ...`, in `shortcuts.test.ts` (single shortcuts) and `command-registry.test.ts` (the "order" rows through `runShortcut`); one case per group also with `metaKey`.
3. Update the comment at the top of `shortcuts.ts` to state the four rules, and `docs/plans/11-ui-architecture.md`'s Keyboard bullets (lines 505 to 511) with the "key matches win" rule and the DE panel key (D5).
4. Fill Result in `coverage.md` for X1, X2, X4 (Windows and Linux), X6, X7, X8, X9.
5. The existing e2e and unit tests that press shortcuts (US layout in CI) must still pass: run `cd apps/web && bunx --bun vitest run src/lib/commands` locally and read every e2e shard after the push.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/commands`, `bun run check`.

## Steps

1. `git pull` on `feat/keyboard-layouts`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#102] ...` or `test:[#102] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
