# Part 3: Sessions (SV-04.2 to SV-04.5, SV-04.7 to SV-04.9)

## Goal

The `sessions` table, the 32-byte token and its SHA-256 hash, the `dbtablesketch_session` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/`, 30 days, `Secure` only when `DBTABLESKETCH_PUBLIC_URL` is https), `POST /api/auth/sign-in`, `GET /api/auth/session`, `POST /api/auth/sign-out` and `sign-out-everywhere`, renewal and expiry on a fake clock, sessions surviving a restart, and `POST /api/setup` signing the admin in.

## Read first

1. This plan's README (Rules, Decisions D1 to D8, Handoff: part 2's ports, fakes and codes).
2. `docs/plans/acceptance/07-platform.md`, SV-04.2 to SV-04.5 and SV-04.7 to SV-04.9 only; `docs/plans/04-decisions.md`, D3's row Sessions only.
3. `crates/dbtablesketch-server/src/`: `features/auth/{routes.rs, handlers.rs, dto.rs, setup_service.rs, password.rs, clock.rs}`, `features/accounts/repository.rs`, `state.rs`, `error.rs`, `config.rs` (how a setting is added, `SETTING_DEFINITIONS`), `infrastructure/db/sqlite.rs`.
4. `crates/dbtablesketch-server/tests/common/mod.rs` and `tests/setup.rs` (the fakes, `valid_password()`, how a test opens SQLite).

## Known facts

1. D3's Sessions row: the cookie holds an opaque token of 32 random bytes from the OS (`getrandom`, exact; already in the tree through argon2), encoded as URL-safe base64 or hex (recorded); the `sessions` row holds only its SHA-256 (`sha2`, exact) as hex, with the user, created, last used and expiry times. Migration `0003_sessions.sql`: `sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL, last_used_at TEXT NOT NULL, expires_at TEXT NOT NULL)` and an index on `user_id`.
2. A `SessionRepository` port (`features/auth/repository.rs`, next to `SetupState`): create, find by token hash (with the user), renew, delete one, delete every session of a user; the SQLite adapter writes on the writer pool. A `SessionService` (`features/auth/session_service.rs`) holds the rules: 30 days from the last use, renewed when more than one day has passed since the last renewal (SV-04.8: update `last_used_at` and `expires_at` and send the cookie again with a fresh `Max-Age`), an expired session answers 401 and its row is deleted. All times from `Clock` (the tests use `FixedClock::set`).
3. A `CurrentUser` extractor (`FromRequestParts`) reads `dbtablesketch_session` from the `Cookie` header, asks the service, and answers 401 `unauthenticated` ("Sign in to continue.") when the cookie is missing, unknown or expired. Part 4 reuses it for every API route that needs a user (SV-04.14).
4. The cookie (SV-04.4): `dbtablesketch_session=<token>; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`, plus `; Secure` only when `DBTABLESKETCH_PUBLIC_URL` starts with `https://`. Clearing it: the same attributes with an empty value and `Max-Age=0`. Writing and reading the header by hand is a few lines; a cookie crate is fine too (exact, recorded). `DBTABLESKETCH_PUBLIC_URL` (`--public-url`, key `public_url`, no default) is a new setting: an absolute `http://` or `https://` URL, else the SV-01.6 stop naming it; add it to `SETTING_DEFINITIONS`, `config.example.toml` and `Settings` (SV-01.7's tests enforce all three), and give `AppState` what the cookie needs (for example `secure_cookies: bool`, and the origin for part 4's SV-04.13).
5. Endpoints (`features/auth/routes.rs`): `POST /api/auth/sign-in` `{email, password}`: 200 `{"user":{...}}` with the cookie, or 401 `invalid_credentials` "Email or password is incorrect" for a wrong password and an unknown email alike, byte for byte, and an unknown email still runs one `verify` against a fixed dummy argon2id hash (SV-04.3, checked with `CountingPasswordHasher::verify_count()`); `GET /api/auth/session`: 200 `{"user":{...}}` or 401 `unauthenticated`; `POST /api/auth/sign-out`: deletes the session when there is one, clears the cookie, 204; `POST /api/auth/sign-out-everywhere`: needs a session, deletes every session of the user, clears the cookie, 204. `POST /api/setup` now also signs the admin in: its 201 sets the cookie (`handlers::setup`). The 422 for a bad body on sign-in is D6's `invalid_fields` only for an empty email or password; the rate limit is part 5's.
6. Tests (`tests/sessions.rs`, `// AC:` above each): `SV-04.2` (sign-in with the email in other case and with spaces, the user back and the cookie; the session endpoint with and without it), `SV-04.3` (the two 401 bodies equal byte for byte; `verify_count()` 1 for an unknown email), `SV-04.4` (the attributes, without and with an https public URL), `SV-04.5` (after sign-in no column of `sessions` holds the cookie's token, `token_hash` is its SHA-256), `SV-04.7` (sign in on a SQLite file, build a new `AppState` on the same file, the old cookie answers 200), `SV-04.8` (fake clock: used after 12 hours, no renewal; after 2 days, renewed with a new `Max-Age` and a later `expires_at`; after 31 days unused, 401 and the row gone), `SV-04.9` (sign-out deletes the row and sends `Max-Age=0`; sign-out-everywhere with two sessions of one user and one of another: both of the first answer 401, the other still 200). Plus setup's 201 now sets the cookie and the session endpoint answers the admin.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `migrations/sqlite/0003_sessions.sql`, `src/features/auth/{mod.rs, repository.rs, session_service.rs, current_user.rs, cookie.rs, routes.rs, handlers.rs, dto.rs}`, `src/infrastructure/db/sqlite.rs`, `src/config.rs`, `config.example.toml`, `src/state.rs`, `src/error.rs`, `tests/common/mod.rs`, `tests/sessions.rs`, `tests/first_run.rs` (migrations `[1, 2, 3]`), `tests/settings.rs` if it lists settings, `Cargo.lock`, this plan's README.

1. The migration, port and adapter (facts 1, 2).
2. The service, extractor and cookie (facts 2 to 4) and the new setting.
3. The endpoints and setup's cookie (fact 5).
4. The tests (fact 6).

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-04.2, SV-04.3, SV-04.4, SV-04.5, SV-04.7, SV-04.8, SV-04.9 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
