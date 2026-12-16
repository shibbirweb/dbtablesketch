# Part 2: the DELETE /api/account endpoint

## Goal

`DELETE /api/account` with `{password, confirmation}`: 204 and the cookie cleared when the password is right and the confirmation equals the user's email; 422 `wrong_password` (counted as a failed sign-in, AC-01.7) or `confirmation_mismatch` otherwise, deleting nothing; 409 `last_admin` for the instance admin. Afterwards every old cookie answers 401, the old email signs in with `invalid_credentials`, and the old diagram ids answer 404 (AC-02.2, AC-02.4, AC-02.5 server half).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-02 and AC-01.7.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. `account_service.rs` `change_password` checks the current password with the sign-in limiter (AC-01.7), and `features/auth/handlers.rs` `sign_out_everywhere` answers `cleared_cookie_answer`: the patterns to copy.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/delete-account`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the AC-02.2, AC-02.4 and AC-02.5 API tests pass in CI on SQLite and PostgreSQL and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
