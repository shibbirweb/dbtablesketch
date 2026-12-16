# Part 3: the cards and the first-use state

## Goal

On the server build `/` shows the signed-in user's diagrams as cards from one `GET /api/diagrams`, never another user's; each card shows the thumbnail (loaded by revision) or a placeholder with dialect and table count ("7 tables", "Empty diagram"), the name, description, dialect, table count, "Edited <time>" and "Created <time>"; the card is a link to `/d/<id>` (click or Enter opens it, Ctrl/Cmd+click or middle click a new tab); with no diagrams, "No diagrams yet" with New diagram and Import, replaced by the list once one exists (DM-01.1, DM-01.3, DM-01.4, DM-01.7, DM-11.1).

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

- When the Playwright tests for DM-01.1 (two users), DM-01.3, DM-01.4, DM-01.7 and DM-11.1 pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
