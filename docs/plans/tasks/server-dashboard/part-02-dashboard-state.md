# Part 2: the dashboard state

## Goal

`ServerStorage`'s list gives the server's fields (description, created time, thumbnail revision, favorite); a rune-based dashboard state class sorts by Last edited (default, newest first), Created (newest first) or Name (A to Z, ignoring case) and remembers the sort in that browser, reads All or Favorites from `?view=favorites`; the time text reads "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago" and a date from 7 days on, with the exact local time for the tooltip; the core refuses a name that is empty after trimming (DM-01.2 and DM-10.3 logic, DM-08.3 core half, DM-11.2).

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

- When the Vitest tests for DM-01.2, DM-10.3, DM-11.2 (a fake clock) and the core test for DM-08.3 pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
