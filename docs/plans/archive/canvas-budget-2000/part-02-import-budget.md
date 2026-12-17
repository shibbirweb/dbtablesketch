# Part 2: measure and set the 1 MB import budget

## Goal

The 1 MB SQL import's time budget (`import.milliseconds`, PF-03.1 as reworded) is set by D1's rule from the same CI runs part 1 read, so the `performance` job stops failing first attempts on the import on slow runners (D3); the import's long-task rule stays.

## Read first

1. This plan's README (Rules, D1 to D3, Handoff: what part 1 left).
2. `docs/plans/acceptance/07-platform.md`, PF-03.1 (as reworded) and CR-04.9.
3. `docs/plans/tasks/canvas-budget-2000/measurements.md` (part 1's window and method).
4. `performance-budgets.json` (the `import` block and its part of `$comment`), `scripts/performance-budgets.test.ts`.
5. `apps/web/tests/performance/import-speed.spec.ts` lines 1 to 20 and the `CR-04.9 PF-03.1` test (line ~286).
6. Part 1's scratch scripts in `~/prefetch/dbtablesketch/canvas-budget-2000/` (reuse them; they already fetch each attempt's own log through the jobs API, since `gh run view --job <id> --log` returns the latest attempt's log for every attempt).

## Known facts

1. Part 1 counted PF-03.1 failing 37 of 172 measured `performance` job attempts and 29 of 119 first attempts (2026-12-16 09:36 to 2026-12-17 17:09 UTC).
2. The import test prints `<bytes> bytes of SQL (<n> tables) imported in <ms> ms (counts <ms> ms, apply <ms> ms)` per attempt (twice when the first misses), in the same `performance` job step; misses seen on 2026-12-17: 1014 to 1201 ms against 1000.
3. The budget today: `import.milliseconds` 1000, `import.longestTaskMilliseconds` 50, `import.attempts` 2.

## Code

Files: `docs/plans/tasks/canvas-budget-2000/measurements.md`, `performance-budgets.json`, `scripts/performance-budgets.test.ts`, `apps/web/tests/performance/import-speed.spec.ts` (title and comments only, if they name 1000 ms or "under a second"), this README.

1. Measure: from the same job attempts as part 1 (and any newer ones), every import time line; also whether the import's longest-task check (no task over 50 ms) failed in any of them. Add an `## Import (PF-03.1)` section to `measurements.md`: the window, the worst, 95th percentile and median of the total time and of its counts and apply parts, the count of attempts over 1000 ms, and the budget D3 gives (worst plus about 10%, rounded up to the next 50 ms). If the long-task check also failed in more than a few attempts, stop with `Part 2 blocked:` (D3 keeps it).
2. `performance-budgets.json`: `import.milliseconds` to D3's number; in `$comment`, that it comes from `docs/plans/archive/canvas-budget-2000/measurements.md` and #694 and that only the owner widens it.
3. `scripts/performance-budgets.test.ts`: a `test("PF-03.1 ...")` that the import budget is at least 1000 ms, that its long-task budget is still 50 ms and that `autoLayout.milliseconds` is still 500.
4. `import-speed.spec.ts`: the test's title already reads the budget (`takes under ${budget.milliseconds} ms`); fix any comment that says "under a second".
5. When CI on the head commit passes (every check, CodeQL included; say whether `performance` passed on its first attempt), write the pull request description (what #694 was, the owner's three choices, the numbers for 15%, 35% and the import and where they come from, a plain bullet test plan, no closing keyword, no AI references) and `gh pr ready`.

## Steps

1. `git pull` on `fix/canvas-budget-2000`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/performance-budgets.test.ts`, `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When `measurements.md` has the import section, `import.milliseconds` follows D3, the budgets test passes, every check on the head commit passes and the pull request is ready.

## Review before ending

- No secret or token in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff (the numbers, whether `performance` passed on its first attempt).
