# Part 3: autosave from the diagram's setting

## Goal

In server mode autosave reads the diagram's `autosave_seconds`: a save about a second after editing stops and at least every `autosave_seconds` while editing goes on (20 on a new diagram); `null` turns it off, so only Save saves and the status says "Unsaved changes" until then; Diagram settings in server mode has the switch and the interval (20 seconds, 1 minute, 5 minutes), applied at once without a reload (DM-03.3, DM-03.4, DM-05.6).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03.3, DM-03.4, DM-05.1 (context: the dialog's other fields are DM-05's later task) and DM-05.6.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. `AutosaveTimer` takes a quiet wait and a longest wait; static mode's switch is a browser preference (PG-17.2) and stays.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-03.3, DM-03.4 and DM-05.6 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
