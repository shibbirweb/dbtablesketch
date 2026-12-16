# Part 7: saving on the server build, and the pull request ready

## Goal

Playwright on the server build for the save status and saving end to end (DM-03.2: "Saving...", "Saved" with the time, "not saved", the conflict choice) and whatever the earlier parts left to a page test; the `CHANGELOG.md` lines; the pull request description and `gh pr ready`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03 and DM-07.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The CHANGELOG says only what works: on a self-hosted server, diagrams save to the server without asking where, autosave per diagram in Diagram settings, and New diagram creates the diagram on the server (empty, from SQL or from a file).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-03.2 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
