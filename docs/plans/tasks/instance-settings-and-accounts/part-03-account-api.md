# Part 3: the account API

## Goal

`GET /api/account` and `PATCH /api/account` (the name; the email only with the right `current_password`, else 422 `wrong_password`; 409 `email_taken`), and `POST /api/account/password` (the current password, a new one meeting SV-04.10; this session kept, every other session of the user deleted); a wrong `current_password` counts as a failed sign-in for SV-04.11, so five answer 429.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-01.5 to AC-01.7.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. `UserRepository::set_password_hash` exists (for `reset-password`); `SessionRepository::delete_user_sessions` deletes every session of a user, so keeping one needs a method that deletes all but the current token's hash.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server tests (PostgreSQL 15)` job runs the database tests on PostgreSQL) and fix what this part broke.

## Done when

- When the AC-01.5 (API), AC-01.6 and AC-01.7 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
