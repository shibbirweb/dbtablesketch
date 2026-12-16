# Part 10: accessibility, and the pull request ready

## Goal

Each card is one link named "orders, MySQL, 7 tables, edited 5 minutes ago"; Tab reaches each card's link, star and menu button in order with focus visible; the menu opens with Enter or Shift+F10 and works with the arrow keys; axe finds no violations on the dashboard, its first-use state and its dialogs; the CHANGELOG lines; the pull request description and `gh pr ready` (DM-11.5).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, the criteria this part covers.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-11.5 Playwright tests pass in CI, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
