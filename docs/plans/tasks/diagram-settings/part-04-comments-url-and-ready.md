# Part 4: comments collapsed, the URL on rename, and the pull request ready

## Goal

Table comments collapsed on makes the diagram open with View > Show comments off for everyone who opens it, whatever their remembered choice; off keeps the remembered choice; applying it changes the canvas at once (DM-05.5). Renaming never changes the diagram's URL: `/d/<id>` still opens it after a rename (DM-05.7, the server build). The CHANGELOG line; the pull request description and `gh pr ready`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-05.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/diagram-settings`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-05.5 and DM-05.7 tests pass in CI, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
