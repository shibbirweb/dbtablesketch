# Part 3: the PostgreSQL adapters for every port and tests on either database

## Goal

`infrastructure/db/postgres.rs` implements every port the SQLite adapter does (health, setup state, users with the atomic first user, sessions), `main.rs` builds `AppState` from either database, and the server's repository and API tests run on SQLite by default or on PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set, each test on a database of its own (for example a fresh schema or database per test, dropped after).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, the server tests (no criterion of its own; SV-07.5 is part 4's) only.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. D3: typed pools, one adapter per database, the same behavior (the first user created atomically, `INSERT ... ON CONFLICT` or `WHERE NOT EXISTS`; email matched case-insensitively with `lower()` on PostgreSQL where SQLite uses `COLLATE NOCASE`). `AppState::with_database` takes the ports rather than a `SqliteDatabase`. The tests' database comes from one helper in `tests/common/mod.rs`, so every repository and API test uses it; local runs without PostgreSQL stay on SQLite.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/server-postgres`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the the server tests (no criterion of its own; SV-07.5 is part 4's) tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
