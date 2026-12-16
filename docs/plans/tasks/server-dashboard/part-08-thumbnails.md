# Part 8: thumbnails

## Goal

After a save the editor renders a WebP of the whole diagram (at most 640 by 400 pixels, the image export of EX-07 in the Online docs style) and uploads it with SV-06.13, at most once every 60 seconds while editing goes on and once more for the last save before leaving the editor inside the app; the save request always goes first, and a failed render or upload leaves the save status as it is; the card loads the image by revision (DM-01.6, DM-01.7).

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

- When the Playwright tests for DM-01.6 (a failing upload still shows "Saved") and DM-01.7 (a later save shows the new image) pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
