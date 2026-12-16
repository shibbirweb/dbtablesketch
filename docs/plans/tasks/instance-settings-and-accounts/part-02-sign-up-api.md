# Part 2: the public answer and sign-up

## Goal

`GET /api/instance/public` (no session; only `sign_up_open`, D3) and `POST /api/auth/sign-up`: 403 `sign_up_closed` before reading the body while sign-up is off; while it is on, a name, an email and a password (SV-04.10's rule) create a user with the role `member`, sign them in with SV-04.4's cookie and answer 201; 422 field errors; 409 `email_taken` for an existing email compared without case after trimming, counted by SV-04.11's per-address limit.

## Read first

1. This plan's README (Rules, Decisions D2, D3, D6, Handoff: part 1's service).
2. `docs/plans/acceptance/07-platform.md`, SV-05.6 and SV-05.7; `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-01.2 and AC-01.3.
3. `crates/dbtablesketch-server/src/features/auth/setup_service.rs` lines 60 to 165 (`create_instance_admin`: field rules, hashing off the async threads, `user_id_at`), `handlers.rs` (`setup` and `signed_in_answer`: 201 with the session cookie), `session_service.rs` lines 90 to 160 (`start_session`, `sign_in` with the limiter), `sign_in_limit.rs` lines 49 to 105 (`locked_until`, `record_failure`), `client_address.rs` lines 1 to 30, `routes.rs`.
4. `crates/dbtablesketch-server/src/features/accounts/{mod.rs, repository.rs}` (`name_field_error`, `email_field_error`, `UserRepository`, `NewUser`) and the `create_first_user` impls in `infrastructure/db/{sqlite.rs, postgres.rs}`.
5. `crates/dbtablesketch-server/src/features/instance/{service.rs, routes.rs, dto.rs}` (part 1: `InstanceSettingsService::read()`).
6. `crates/dbtablesketch-server/tests/setup.rs` lines 1 to 80 (a setup through the router, the cookie read back).

## Known facts

1. Checked 2026-12-16 on `6a4b7d7a`: `users.email` is `UNIQUE COLLATE NOCASE` on SQLite and has a unique `lower(email)` index on PostgreSQL, so a second account for one email fails at the insert. `UserRepository::create_member(new_user) -> Result<Option<User>, AppError>` (`None` on that unique clash, through `ON CONFLICT DO NOTHING` or the database's unique violation code; record which) avoids a check-then-insert race. Emails are stored trimmed (as setup does).
2. Order in `POST /api/auth/sign-up`: sign-up closed (`InstanceSettingsService::read().sign_up_open` false) answers 403 `sign_up_closed` ("Sign-up is closed on this instance. Ask its admin for an account.") before the body is read (take the body as `Result<Json<...>, JsonRejection>` and check the setting first); then the sign-in limit for the client address (429 `too_many_sign_ins` with `Retry-After`, as sign-in); then the body (400 `invalid_json`), the field rules (422 `invalid_fields`, every failing field: `name_field_error`, `email_field_error`, the password rule SV-04.10); then the insert: `None` is 409 `email_taken` ("An account with this email already exists.") and `record_failure(client_address, email, now)`, so repeated 409s lock the address as failed sign-ins do (AC-01.3).
3. A created member is signed in as setup does: `SessionService::start_session(user)` and the cookie, 201 with the user (`UserBody`).
4. D3: `GET /api/instance/public` needs no session and answers exactly `{"sign_up_open": <bool>}`; it must be reachable before and after setup's guard as `/api/setup` is (check `PATHS_OPEN_BEFORE_SETUP` in `auth/guards.rs`; before setup it can answer `false`, recorded), and through the cross-origin check like any `GET`.
5. CodeQL: password and email literals in tests are built at run time (server-accounts D8); no user id or email in assert messages.

## Code

Files: `src/error.rs` (`SignUpClosed` 403 `sign_up_closed`, `EmailTaken` 409 `email_taken`), `src/features/accounts/repository.rs` (`create_member`, `MEMBER_ROLE`), `src/infrastructure/db/{sqlite.rs, postgres.rs}`, `tests/common/mod.rs` (the fake users repository if it implements the trait), new `src/features/auth/sign_up_service.rs` (or a function on `SetupService`'s neighbour; `FromRef<AppState>`), `src/features/auth/{handlers.rs, dto.rs, routes.rs, guards.rs}`, `src/features/instance/{handlers.rs, routes.rs, dto.rs}` (the public answer), new `tests/sign_up.rs`, `scripts/ci/server-tests-on-both-databases.ts` (`sign_up` in `databaseTestFiles`), this plan's README.

1. `create_member` on both adapters (fact 1) with a repository test in `tests/sign_up.rs` (or `diagram_repository.rs`'s style): the same email in another case gives `None` and one row.
2. `SignUpService::sign_up(input: SignUpInput { name, email, password, client_address }) -> Result<User, AppError>` (fact 2), the handler `sign_up` (201 with the cookie, fact 3) at `/auth/sign-up` in `auth_routes()`.
3. `GET /api/instance/public` (fact 4) in `instance_routes()`.
4. `tests/sign_up.rs` (`// AC:` above each): SV-05.6 (closed: 403 `sign_up_closed` for a valid body and for a body that is not JSON, and no user row); SV-05.7 (signed out, the answer is exactly `{"sign_up_open": false}`, then `true` after the admin opens it); AC-01.2 (open: an empty name, a bad email and a short password give 422 with all three fields and no row; a good body gives 201, a `member` row and a cookie that `GET /api/auth/session` accepts); AC-01.3 (` Ana@Example.com ` after `ana@example.com` gives 409 `email_taken` and one row; enough 409s from one address give 429).

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server tests (PostgreSQL 15)` job runs the database tests on PostgreSQL) and fix what this part broke.

## Done when

- When the SV-05.6 (API), SV-05.7, AC-01.2 and AC-01.3 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
