# Part 4: leaving the editor, and one save at a time

## Goal

Leaving the editor inside the app (the logo, File > Close) with unsaved changes saves first when autosave is on and asks Save, Don't save or Cancel when it is off, as PG-08.7; autosave sends one save at a time, and edits made while a save runs go in the next save with the revision the first one answered, so a burst of edits never gives a 409 from the same tab (DM-03.6, DM-03.7).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03.6, DM-03.7 and PG-08.7.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. `AutosaveTimer` already runs one save at a time (`#isSaving`, a rerun when a timer fires during a save); DM-03.7's test delays the first response and checks the second save's `base_revision`.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-03.6 and DM-03.7 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
