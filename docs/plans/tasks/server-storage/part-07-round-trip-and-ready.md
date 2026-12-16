# Part 7: a saved diagram reopens the same, and the pull request ready

## Goal

Playwright on the server build edits the online shop diagram (adds a table, renames a column, moves a table), saves, reloads and finds all three (the Playwright half of SV-06.8); the `CHANGELOG.md` line; the pull request description and `gh pr ready`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-06.8.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The online shop fixture reaches the server through `POST /api/diagrams` in the test's setup, then the page opens `/d/<id>`.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-06.8 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
