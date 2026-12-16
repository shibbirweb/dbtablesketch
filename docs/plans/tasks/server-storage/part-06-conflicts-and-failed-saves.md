# Part 6: revision conflicts and failed saves in the editor

## Goal

A 409 `revision_conflict` pauses autosave and shows "This diagram was changed in another tab or browser." with Reload and Save as a copy; a network error or a 5xx shows "Not saved" with the reason, keeps the changes and tries again at the next autosave or Save; closing the tab with unsaved changes asks first. Playwright against the server opens one diagram in two pages for the conflict.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-06.10 and SV-06.11; `docs/plans/acceptance/02-diagrams-and-storage.md`, PG-08.4.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The design preview has no conflict dialog or "Not saved" state: build them from the shared dialog and save status components, as the static editor's other save dialogs are.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-06.10 and SV-06.11 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
