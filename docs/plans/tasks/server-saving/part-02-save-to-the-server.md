# Part 2: save to the server, never asked where

## Goal

In server mode a diagram's save place is always the server: Save (the save status, File > Save, Ctrl/Cmd+S) saves through `PUT` and never opens Save as; with no unsaved changes it sends no request and the status stays "All changes saved"; Save as, the first-visit save-place question, the new diagram place choice and the File menu's autosave switch are not shown (D2); the status reads "Saving...", then "Saved" with the time (DM-03.1, DM-03.2).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03.1, DM-03.2, PG-11.3 and PG-11.4; `docs/plans/archive/server-storage/README.md` D13 to D22.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Today (server-storage part 5, D16): a diagram opened from the server has `savePlace` `server` once `savedAt` is set; a new diagram has none, so Save opens Save as, whose Browser choice saves to the server through `ServerStorage`.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-03.1 and DM-03.2 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
