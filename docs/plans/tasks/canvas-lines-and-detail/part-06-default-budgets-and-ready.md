# Part 6: the default view's budgets from CI, ready

## Goal

The default view's speed check (CV-25.4) gets real budgets from 10 CI runs by #694's rule, replacing the measuring stage's, and the pull request is ready.

## Read first

1. This plan's README (Rules, D3, D4, Handoff: what part 5 left).
2. `docs/plans/acceptance/01-canvas-editor.md` CV-25.4.
3. `docs/plans/tasks/canvas-lines-and-detail/measurements.md`.
4. `performance-budgets.json` (the `canvas` block and its `$comment`), `scripts/performance-budgets.test.ts`, `apps/web/tests/performance/canvas-speed.spec.ts` (the CV-25.4 test), and part 4's saved budgets test patch in `~/prefetch/dbtablesketch/canvas-lines-and-detail/`.

## Known facts

1. Detailed by the adviser just before this part starts, from part 5's Handoff.

## Code

1. Detailed by the adviser just before this part starts, from part 5's Handoff.

## Steps

1. `git pull` on `feat/canvas-lines-and-detail`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/performance-budgets.test.ts`, `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CV-25.4 budgets come from 10 CI runs, the budgets test passes, every check on the head commit passes and the pull request is ready.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
