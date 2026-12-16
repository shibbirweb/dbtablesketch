# Part 7: the account page, and the pull request ready

## Goal

`/settings/account` shows and changes the name and email (the email with the current password), changes the password, and has Sign out and Sign out everywhere (after a confirmation), both ending on `/login`; the values hold after a reload. Then the `CHANGELOG.md` lines and the pull request ready.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-01.5 and AC-01.8.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The account API is part 3's (`GET`, `PATCH /api/account`, `POST /api/account/password`); sign-out endpoints are SV-04.9's.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the AC-01.5 and AC-01.8 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
