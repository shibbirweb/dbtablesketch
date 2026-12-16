# Part 3: the account API

## Goal

`GET /api/account` and `PATCH /api/account` (the name; the email only with the right `current_password`, else 422 `wrong_password`; 409 `email_taken`), and `POST /api/account/password` (the current password, a new one meeting SV-04.10; this session kept, every other session of the user deleted); a wrong `current_password` counts as a failed sign-in for SV-04.11, so five answer 429.

## Read first

1. This plan's README (Rules, Decisions D6, D7, Handoff: part 2's sign-up).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-01.5 to AC-01.7.
3. `crates/dbtablesketch-server/src/features/accounts/{mod.rs, repository.rs}` (`name_field_error`, `email_field_error`, `UserRepository`, `User`, `UserWithPasswordHash`) and the `UserRepository` impls in `infrastructure/db/{sqlite.rs, postgres.rs}` (`create_member`, `set_password_hash`).
4. `crates/dbtablesketch-server/src/features/auth/current_user.rs` lines 15 to 50 (`CurrentUser`), `session_service.rs` lines 40 to 60 (`session_token_hash`) and 110 to 230 (`sign_in` with the limiter, `authenticate`, `sign_out_everywhere`), `password.rs` (the rule and the hasher port), `sign_up_service.rs` (part 2: the limiter and a clash), `repository.rs` (`SessionRepository`), `cookie.rs` (`session_token_from_headers`).
5. `crates/dbtablesketch-server/tests/sign_up.rs` lines 1 to 100 (`TestServer` with one limiter across requests, the signed-in requests).

## Known facts

1. Checked 2026-12-16 on `f5f58096`: `CurrentUser` holds only `user`; keeping this session needs its token hash, so `CurrentUser` gains `session_token_hash` (filled where the token is read), recorded. `SessionRepository` has `delete_user_sessions(user_id)` (all of them); add `delete_other_user_sessions(user_id, kept_token_hash)` on both adapters.
2. `UserRepository` has no find by id or update: add `find_with_password_hash(user_id)` (the password check needs the hash) and `update_profile(user_id, name, email, updated_at) -> Result<ProfileUpdate, AppError>` with `ProfileUpdate { Updated(User), EmailTaken, NotFound }` (the email clash from the unique index in the update's own statement: `UPDATE ... ` fails with a unique violation, mapped by its database error code on each side, recorded; or a conditional update `WHERE NOT EXISTS (... lower(email) = lower(?) AND id <> ?)` on both).
3. `PATCH /api/account` takes `{name?, email?, current_password?}`: the name alone needs no password; an email different from the stored one (compared without case after trimming) needs `current_password`, else 422 with the field `current_password` and the code `wrong_password` (a missing one too). A wrong `current_password` calls `SignInLimiter::record_failure(client_address, the user's email, now)` and a locked address or email answers 429 `too_many_sign_ins` with `Retry-After` before the password is checked (AC-01.7). 200 with the user (`UserBody`).
4. `POST /api/account/password` takes `{current_password, new_password}`: the current one checked as in fact 3 (422 `wrong_password`, counted), the new one by `password_field_error` under `new_password` (422 `invalid_fields`), then `set_password_hash` and `delete_other_user_sessions`, 204. The request's own cookie keeps working; another browser's answers 401 (AC-01.6).
5. `GET /api/account` answers the user (`UserBody`); every account route needs a session (401).
6. Password checks run off the async threads (`spawn_blocking`, as setup's hashing); test passwords built at run time (CodeQL).

## Code

Files: `src/features/accounts/{repository.rs, mod.rs}`, new `src/features/accounts/{account_service.rs, handlers.rs, dto.rs, routes.rs}`, `src/features/auth/{current_user.rs, repository.rs}`, `src/infrastructure/db/{sqlite.rs, postgres.rs}`, `src/routes.rs`, `src/error.rs` (`WrongPassword` as an `invalid_fields` answer or a variant, recorded), `tests/common/mod.rs` (the fakes), new `tests/account.rs`, `scripts/ci/server-tests-on-both-databases.ts` (`account` in `databaseTestFiles`), this plan's README.

1. The repository methods (facts 1, 2) on both adapters, with repository tests.
2. `AccountService` (`FromRef<AppState>`: users, sessions, the hasher, the limiter, the clock) with `update_profile` and `change_password` (facts 3, 4); handlers and `account_routes()` (`/account` `get` and `patch`, `/account/password` `post`) merged into `api_routes`; the client address through `ClientAddress`.
3. `tests/account.rs` (`// AC:` above each): AC-01.5 (the name changes without a password; the email changes only with the right one; a wrong or missing one gives 422 `wrong_password` and changes nothing; another account's email in another case gives 409 `email_taken`; `GET /api/account` answers the new values after a new `AppState`); AC-01.6 (a wrong current password gives 422; a short new one gives 422 on `new_password`; a good change gives 204, the same cookie still answers `GET /api/account`, a second session's cookie answers 401, and signing in with the new password works); AC-01.7 (five wrong current passwords, the sixth try answers 429 with `Retry-After`, through one `TestServer` limiter).

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server tests (PostgreSQL 15)` job runs the database tests on PostgreSQL) and fix what this part broke.

## Done when

- When the AC-01.5 (API), AC-01.6 and AC-01.7 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
