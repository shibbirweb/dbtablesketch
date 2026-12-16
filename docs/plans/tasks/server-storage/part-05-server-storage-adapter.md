# Part 5: the app saves to the server

## Goal

In the server build (`PUBLIC_APP_MODE=server`) the app's storage is a `ServerStorage` adapter over `/api/diagrams`, opening `/d/<id>` from the server and saving with the revision it opened or last saved (`base_revision`); autosave sends a save only when the diagram has unsaved changes, and at once when the tab is hidden with unsaved changes. Static mode is unchanged.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-06.9; `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03 (for context only: its criteria are a later task).
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. `StorageAdapter` (`apps/web/src/lib/storage/storage-adapter.ts`) has no revision; the server adapter keeps the revision per open diagram, or the port gains it (record the choice as a decision).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-06.9 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
