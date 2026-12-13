# Part 3: the PostgreSQL adapters for every port and tests on either database

## Goal

`infrastructure/db/postgres.rs` implements every port the SQLite adapter does (health, setup state, users with the atomic first user, sessions), `main.rs` builds `AppState` from either database, and the server's repository and API tests run on SQLite by default or on PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set, each test on a database of its own (for example a fresh schema or database per test, dropped after).

## Read first

1. This plan's README (Rules, Decisions D1 to D3, Handoff: part 2's API and the laptop's PostgreSQL 17).
2. `crates/dbtablesketch-server/src/infrastructure/db/{mod.rs, sqlite.rs, postgres.rs}` (the SQLite adapter is the reference for every port), `src/state.rs` (`with_database`, `with_embedded_app`), `src/main.rs` (`open_app_database`, `POSTGRES_NOT_FINISHED_MESSAGE`, the `reset-password` path).
3. The ports only: `features/health/mod.rs` (`HealthCheck`), `features/auth/repository.rs` (`SetupState`, `SessionRepository`), `features/accounts/repository.rs` (`UserRepository`).
4. `crates/dbtablesketch-server/tests/common/mod.rs` (`fresh_data_folder`, the fakes) and two tests that open a real database: `tests/sessions.rs` (`TestServer`) and `tests/setup.rs`.

## Known facts

1. D3: `PostgresDatabase` implements `HealthCheck`, `SetupState`, `UserRepository` and `SessionRepository` with the SQLite adapter's behavior, value for value (ids and times are `TEXT` on both, part 2). Email lookups trim the input and compare `lower(email) = lower($1)` (the `users_email_lower` index).
2. The first user must stay atomic on PostgreSQL (SV-03.5): SQLite's single writer makes `INSERT ... WHERE NOT EXISTS` safe, but under PostgreSQL's default isolation two transactions can both see no user and both insert. Take a lock first in one transaction (`LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE`, or `pg_advisory_xact_lock` on a fixed key, recorded), then insert when none exists. SV-03.5's concurrency test then holds on both databases.
3. One shape for the opened database: for example `AppDatabase { health, setup, users, sessions, closer }` (the ports as `Arc<dyn ...>` plus a way to close the pool) built by `open_app_database(&Settings)` from either `DatabaseLocation`; `AppState::with_database(assets, AppDatabase)` and `with_embedded_app(AppDatabase)`; `reset-password` uses the same. `POSTGRES_NOT_FINISHED_MESSAGE` goes away. Handlers and services stay unaware of the database kind.
4. Tests on either database: one helper in `tests/common/mod.rs` (for example `test_database(test_name) -> TestDatabase`) opens SQLite in a fresh folder by default, or, when `DBTABLESKETCH_TEST_DATABASE_URL` is set (a PostgreSQL URL whose user may create databases), creates a database of its own for that test (`CREATE DATABASE dbtablesketch_test_<unique>`), opens it with `open_postgres_database` (migrations included) and drops it when the test is done where it can (a leftover database in CI's throwaway container is harmless; record how). Every repository and API test that opens a real database goes through it, so one test list runs on both (part 4 runs the PostgreSQL pass in CI). Tests about SQLite itself (`PRAGMA journal_mode`, the file's path, the WAL check) or about reaching PostgreSQL stay database-specific; mark them so part 4's check can list them (for example a name prefix or a constant list, recorded).
5. Local check: the laptop has PostgreSQL 17 running (part 2 used it). Run the whole server test list once with `DBTABLESKETCH_TEST_DATABASE_URL` pointing at it (a role that can create databases; never print its password) and once without, and record both counts. Never install or reconfigure PostgreSQL.

## Code

Files: `crates/dbtablesketch-server/src/infrastructure/db/{mod.rs, postgres.rs, sqlite.rs}`, `src/state.rs`, `src/main.rs`, `tests/common/mod.rs`, every test file that opens a real database (move them onto the helper), `Cargo.lock` if a feature changes, this plan's README.

1. The PostgreSQL adapter for every port (facts 1, 2).
2. `AppDatabase` and the openers (fact 3); `main.rs` and `reset-password` on it.
3. The test helper and the tests moved onto it (fact 4); the local runs (fact 5).

## Steps

1. `git pull` on `feat/server-postgres`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the the server tests (no criterion of its own; SV-07.5 is part 4's) tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
