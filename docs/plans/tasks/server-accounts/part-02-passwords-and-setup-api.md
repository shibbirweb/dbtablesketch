# Part 2: Passwords and the setup API (SV-03.3, SV-03.5, SV-04.10, SV-04.6)

## Goal

The password rule (12 to 128 characters, nothing else, 422 `password_length`, SV-04.10), argon2id hashing at least `m=19456, t=2, p=1` stored as a PHC string (SV-04.6, the stored value), the users repository, and `POST /api/setup` with name, email and password creating the instance admin: 201, 422 with field errors for an invalid email, an empty name or a bad password and no user created (SV-03.3), and two requests at the same time giving one 201 and one 409 with one user stored (SV-03.5).

## Read first

1. This plan's README (Rules, Decisions D1 to D5, Handoff).
2. `docs/plans/acceptance/07-platform.md`, SV-03.3, SV-03.5, SV-04.6 and SV-04.10 only; `docs/plans/04-decisions.md`, D3's rows Auth and Sessions only.
3. `crates/dbtablesketch-server/src/`: `state.rs`, `error.rs`, `routes.rs` (`api_routes`), `features/auth/{mod.rs, repository.rs}`, `infrastructure/db/sqlite.rs`, `migrations/sqlite/0001_users.sql`.
4. `crates/dbtablesketch-server/tests/common/mod.rs` and `tests/first_run.rs` (how tests build state and open a real SQLite file).

## Known facts

1. The ports (D4): `features/auth/password.rs` `PasswordHasher` (`hash(&self, password: &str) -> Result<String, AppError>`, `verify(&self, password: &str, stored: &str) -> bool`; sync, the service runs it in `tokio::task::spawn_blocking` since argon2 takes tens of milliseconds), `features/auth/clock.rs` `Clock` (`now(&self) -> OffsetDateTime`), `features/accounts/repository.rs` `UserRepository` (`create_first_user(&self, new_user: NewUser) -> Result<Option<User>, AppError>`: `None` when a user already exists; `find_by_email(&self, email: &str) -> Result<Option<UserWithPasswordHash>, AppError>` for part 3). Adapters: `infrastructure/argon2_hasher.rs` (the `argon2` crate's `Argon2::default()`, argon2id `m=19456, t=2, p=1`, a random salt from the OS), `infrastructure/system_clock.rs`, the users repository in `infrastructure/db/sqlite.rs` (or `users.rs` next to it). Test fakes in `tests/common/mod.rs`: a fixed `Clock`, a counting `PasswordHasher` (part 3's SV-04.3 uses it).
2. Crates (exact): `argon2` (features for PHC strings and OS salt only), `time` (`formatting`, `parsing`; RFC 3339 text in the `TEXT` columns), `uuid` (`v7`). argon2 in a debug build is slow: give it, and the crates it hashes with, `opt-level = 3` in the dev profile (`[profile.dev.package.argon2]` and `blake2` in the workspace `Cargo.toml`), so tests stay fast; record the measured time per hash.
3. A migration `0002_user_names.sql` adds `name TEXT NOT NULL DEFAULT ''` to `users` (never edit `0001`). Ids are UUID v7 text; `role` is `admin` for the setup user; email stored trimmed, matched with `COLLATE NOCASE` (part 3 signs in by it).
4. SV-03.5: the first user is created atomically on the one writer connection (`INSERT INTO users ... SELECT ... WHERE NOT EXISTS (SELECT 1 FROM users)` and check the rows affected, or `BEGIN IMMEDIATE`), so two requests at the same time give one 201 and one 409 `already_set_up`, and one row. The test sends both at once (`tokio::join!` on two `oneshot` calls over the real SQLite router, part 4's guards not yet there).
5. Field errors (D6, record it): 422 `{"error":{"code":"invalid_fields","message":"Some fields need changes.","fields":{"<field>":{"code":"...","message":"..."}}}}`, one entry per failing field: `name` `name_required` (empty after trimming; also a length limit, for example 100 characters, recorded), `email` `email_invalid` (one `@`, text on both sides, no spaces, at most 254 characters), `password` `password_length` (12 to 128 characters counted as Unicode characters, nothing else, SV-04.10). SV-04.10's "answers 422 with the code `password_length`" is the password field's code; a new `AppError::InvalidFields` variant carries the list.
6. `POST /api/setup` (`features/auth/routes.rs`, `handlers.rs`, `dto.rs`, `setup_service.rs`): body `{name, email, password}`, 201 `{"user":{"id","name","email","role"}}`. Part 3 adds the session cookie to this answer, part 4 the token and the guards. The password is never logged, echoed or kept after hashing.
7. SV-04.6 here is the stored value only: after setup the row's `password_hash` is a PHC string starting `$argon2id$` with `m` at least 19456, `t` at least 2 and `p` at least 1 (parse it); part 5 checks logs and bodies.

## Code

Files: `Cargo.toml` (the dev profile for argon2), `crates/dbtablesketch-server/Cargo.toml`, `migrations/sqlite/0002_user_names.sql`, `src/features/auth/{mod.rs, password.rs, clock.rs, routes.rs, handlers.rs, dto.rs, setup_service.rs}`, `src/features/accounts/{mod.rs, repository.rs}`, `src/features/mod.rs`, `src/infrastructure/{mod.rs, argon2_hasher.rs, system_clock.rs}`, `src/infrastructure/db/sqlite.rs`, `src/state.rs`, `src/error.rs`, `src/routes.rs`, `tests/common/mod.rs`, `tests/setup.rs`, `Cargo.lock`, this plan's README.

1. Ports and adapters (facts 1 to 3), wired into `AppState` (`users`, `password_hasher`, `clock`) and `with_database`.
2. The validation and `AppError::InvalidFields` (fact 5), the setup service and route (facts 4, 6).
3. `tests/setup.rs`, each with `// AC:` above it: `SV-03.3` (an invalid email, an empty name, an 11-character and a 129-character password: 422 with that field's code, no user; a valid body: 201 with the user), `SV-03.5` (fact 4), `SV-04.10` (12 and 128 characters pass, 11 and 129 fail with `password_length`, a 12-character password of only lowercase letters passes, counted in characters, not bytes), `SV-04.6` (fact 7).

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-03.3, SV-03.5, SV-04.6 (the stored hash), SV-04.10 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
