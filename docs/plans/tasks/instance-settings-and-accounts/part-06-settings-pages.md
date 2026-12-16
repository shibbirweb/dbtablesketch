# Part 6: the settings pages

## Goal

The server build's settings layout (`/settings/...`) with its navigation (Account for everyone, Instance only for the admin) and `/settings/instance`: the admin sees and saves `sign_up_open` and `update_check`; a member opening it is sent to `/settings/account` (a first version of that page showing the name and email, which part 7 completes).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-05.1 and SV-05.5; `docs/plans/11-ui-architecture.md`, the routes table.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. A member for the Playwright test comes from part 5's sign-up (the admin turns sign-up on first through the API).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-05.1 and SV-05.5 (page) tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
