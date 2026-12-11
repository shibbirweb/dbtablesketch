# Part 2: Arrange and history

## Goal

The gaps from `coverage.md` closed as the design preview does them, with unit tests naming SE-10.1 (arrange geometry, one undo step, locked tables) and SE-04.1 (every change kind is one history entry that undoes and redoes).

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 2" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Part 1: no code gap. Both pages run every Arrange action from the inspector and the context menu through `features/canvas-ui/arrange-tables.ts` as one undo step leaving locked tables, and every change kind is one history entry undone and redone by the keys. Missing: unit tests of `arrange-tables.ts`, of the real Arrange actions (`commands/table-actions.svelte.ts`) and of SE-04.1 in the core.

## Code

Files: `apps/web/src/lib/features/canvas-ui/arrange-tables.test.ts`, `apps/web/src/lib/commands/table-actions.svelte.test.ts`, `apps/web/src/lib/core/ts-core/history-acceptance.test.ts` (all new), `coverage.md`.

1. The three test files exactly as `coverage.md` "For part 2" items 1 to 3 list them, with the patterns named there (`auto-layout.test.ts`, `column-actions.svelte.test.ts:25` to `:54`, `table-acceptance.test.ts:19` to `:31`, `import.test.ts:653`). One commit per file.
2. If a test shows the code differs from what the criterion and the preview say, do not redesign: keep the failing test out of the commit, write what differs in Handoff and end with `Part 2 blocked: <what>` (D4).
3. Fill Result in `coverage.md` for the rows these tests close.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/canvas-ui/arrange-tables.test.ts src/lib/commands/table-actions.svelte.test.ts src/lib/core/ts-core/history-acceptance.test.ts`, `bun run check`.

## Steps

1. `git pull` on `feat/arrange-and-undo`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#399] ...` or `test:[#399] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
