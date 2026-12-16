# Part 5: the sign-up page

## Goal

`/sign-up` on the server build asks for a name, an email and a password and, while sign-up is open, creates the account, signs in and opens `/` (D5); while it is closed it says "Sign-up is closed on this instance. Ask its admin for an account."; `/login` links to it only while sign-up is open (from `GET /api/instance/public`); a signed-in visitor to `/login` or `/sign-up` is sent to `/`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-05.6; `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-01.1 and AC-01.4.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. `/login` and `/setup` (`apps/web/src/routes/{login,setup}/`, `lib/server-api/auth-client.ts`, `lib/features/accounts/`) are the pattern: a server-only page, the auth client's errors, field errors under each field.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-05.6 (page), AC-01.1 and AC-01.4 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
