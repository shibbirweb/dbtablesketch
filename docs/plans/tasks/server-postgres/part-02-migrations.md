# Part 2: two migration folders, applied in transactions, newer databases refused (SV-07.1, SV-07.3, SV-07.4)

## Goal

`migrations/postgres/` holds the same versions and names as `migrations/sqlite/` (users, user names, sessions) written for PostgreSQL, and a test fails when one folder has a migration the other lacks (SV-07.4); each migration runs in a transaction, a second start applies none, and a database migrated by a newer version stops the binary with a message naming the newest migration it knows (SV-07.3); the SQLite file is created in WAL mode with every migration applied, read back with `PRAGMA journal_mode` and the applied list (SV-07.1).

## Read first

1. This plan's README (Rules, Decisions, Handoff: part 1's `DatabaseLocation`, `open_postgres_database`, `DatabaseError`).
2. `docs/plans/acceptance/07-platform.md`, SV-07.1, SV-07.3 and SV-07.4 only; `docs/plans/04-decisions.md`, D6's Migrations bullet only.
3. `crates/dbtablesketch-server/migrations/sqlite/` (the three migrations), `src/infrastructure/db/{mod.rs, sqlite.rs, postgres.rs}`, `src/main.rs` (`open_app_database`).
4. `crates/dbtablesketch-server/tests/first_run.rs` (how it reads `PRAGMA journal_mode` and the applied migrations today) and `tests/database_choice.rs`.

## Known facts

1. `migrations/postgres/` gets `0001_users.sql`, `0002_user_names.sql` and `0003_sessions.sql`, the same versions and names, written for PostgreSQL with the same columns: ids and times stay `TEXT` (RFC 3339, as SQLite stores them), so the ports' values round-trip the same on both databases (record it); email uniqueness without regard to case is `CREATE UNIQUE INDEX ... ON users (lower(email))` where SQLite has `COLLATE NOCASE`; the sessions foreign key keeps `ON DELETE CASCADE`. `open_postgres_database` runs `sqlx::migrate!("./migrations/postgres")` after connecting, as the SQLite opener runs its own.
2. SV-07.3: sqlx runs each migration in its own transaction unless the file opts out (`-- no-transaction`): a test walks both embedded migrators (`sqlx::migrate!(...).iter()`) and fails on any migration that does not run in a transaction. A second start applies none: open the same SQLite file twice and check the applied list is unchanged (and that the opener reports nothing newly applied, if it can say so). A newer database: add a row for a version the binary lacks to `_sqlx_migrations` (for example 9999), reopen, and the open fails with a message naming the newest migration the binary knows, for example "The app database was migrated by a newer version of DBTableSketch (migration 9999); this build knows migrations up to 3 (sessions)." (sqlx's `MigrateError::VersionMissing`, mapped in `DatabaseError`); the real binary exits 1 with that message (a binary test).
3. SV-07.4: a test reads both folders (`CARGO_MANIFEST_DIR`) and fails, naming the file, when one has a migration file the other lacks or the names differ.
4. SV-07.1: a test opens a fresh data folder with no database setting and checks the file `dbtablesketch.sqlite3` exists, `PRAGMA journal_mode` is `wal`, and the applied migration list is every migration in `migrations/sqlite/` (read from the migrator, not a literal list, so a new migration does not break the test).
5. PostgreSQL runs only in part 4's CI job; the PostgreSQL halves of SV-07.3 run there. If a PostgreSQL server is already running on the laptop (for example one of Herd's services), the part may check the PostgreSQL migrations against it by hand; never install one.
6. `DatabaseError` may move from `sqlite.rs` to `mod.rs` now that both openers use it (recorded if moved).

## Code

Files: `crates/dbtablesketch-server/migrations/postgres/{0001_users.sql, 0002_user_names.sql, 0003_sessions.sql}`, `src/infrastructure/db/{mod.rs, sqlite.rs, postgres.rs}`, `src/main.rs` if its message changes, `tests/migrations.rs` (new), `tests/first_run.rs` if its migration check moves, `tests/binary.rs` (the newer-database exit), this plan's README.

1. The PostgreSQL migrations and running them in the opener (fact 1).
2. The newer-database error and message (fact 2).
3. Tests with `// AC:` above each: `SV-07.1` (fact 4), `SV-07.3` (transactions, second start, newer database through the opener and the binary), `SV-07.4` (fact 3).

## Steps

1. `git pull` on `feat/server-postgres`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-07.1, SV-07.3 and SV-07.4 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
