# Part 6: Edit the name and description

## Goal

Edit in the card menu opens a dialog with the name and description; Save loads the diagram, changes both through the core and saves with SV-06.3, and the card shows them without a reload; a 409 says "This diagram was changed elsewhere. Reload the dashboard and try again."; an empty name keeps Save (and Diagram settings' Apply) disabled with "A diagram needs a name."; long names are cut with an ellipsis on the card and in the editor's top bar with the full name in a tooltip; the description shows two lines at most with a tooltip, and nothing when empty (DM-08.1 to DM-08.5).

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

- When the Playwright tests for DM-08.1 to DM-08.5 pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
