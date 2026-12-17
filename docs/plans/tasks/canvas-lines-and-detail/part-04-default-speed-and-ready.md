# Part 4: the default view's speed budget, ready

## Goal

A speed check for the default view (Optimized view off): a scripted pan of 500 tables at 100%, 35% and 15% within budgets of its own in `performance-budgets.json`, set from its CI measurements by #694's rule (D3); the CHANGELOG lines (the line fix, the default full tables, the Optimized view switch); the pull request description and `gh pr ready` (CV-25.4).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/01-canvas-editor.md` CV-25 and `07-platform.md` PF-01.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/canvas-lines-and-detail`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CV-25.4 check passes in CI with its budgets set from measurements and the pull request is ready and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
