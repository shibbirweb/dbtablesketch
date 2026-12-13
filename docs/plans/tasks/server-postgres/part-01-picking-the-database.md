# Part 1: picking the database, the connect wait and the startup line (SV-07.2, SV-07.7, SV-07.8)

## Goal

`DBTABLESKETCH_DATABASE_URL` picks the database: unset for `dbtablesketch.sqlite3` in the data folder, `sqlite://<path>` for a SQLite file there, `postgres://` or `postgresql://` for PostgreSQL, anything else stops the binary before it listens (SV-07.2). Reaching PostgreSQL waits up to `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` (default 30), then exits non-zero naming the host and never the password (SV-07.7). The startup line names the database kind and its address with any password replaced by `***` (SV-07.8). The PostgreSQL ports come in part 3; until then a PostgreSQL URL connects, then stops with a clear message.

## Read first

1. This plan's README (Rules, Decisions, Handoff).
2. `docs/plans/acceptance/07-platform.md`, SV-07.2, SV-07.7 and SV-07.8 only; `docs/plans/04-decisions.md`, D6's Configuration bullet only.
3. `crates/dbtablesketch-server/src/`: `config.rs` (`DATABASE_URL_SETTING`, how values are checked, `SecretSetting`), `main.rs` (opening the database, the `listening` line), `infrastructure/db/{mod.rs, sqlite.rs}` (`open_sqlite_database`, `database_path`, `DatabaseError`), `state.rs` (`with_database`, `with_embedded_app`).
4. `crates/dbtablesketch-server/tests/settings.rs` and `tests/binary.rs` (how settings errors and the startup line are tested).

## Known facts

1. A `DatabaseLocation` (in `infrastructure/db/mod.rs`): `SqliteFile(PathBuf)` or `Postgres(PostgresUrl)`, worked out from the settings in one function; `config.rs` checks the URL's scheme when it loads the settings (SV-01.6's stop naming `DBTABLESKETCH_DATABASE_URL` or the flag or file key it came from), so any other value never reaches the opener. Keep the URL out of `Debug` and error text (as `SecretSetting` does for the setup token), since it can hold a password.
2. `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` (`--database-connect-seconds`, key `database_connect_seconds`, default 30, a whole number 1 or more): a new setting in SV-01.7's three places.
3. sqlx gains the `postgres` feature (exact version as now). Opening PostgreSQL: `PgPoolOptions` with `PgConnectOptions::from_str`, retrying the first connection every second or so until the connect seconds have passed (`tokio::time::timeout` around a retry loop, recorded), then `DatabaseError::Unreachable { host }` whose message names the host and port only (for example "Could not reach the PostgreSQL database at db.example.com:5432 within 30 seconds."), exit code 1 as other database errors. A test points at `postgres://user:<built password>@127.0.0.1:1/db` with 1 second, runs the real binary, and checks the exit code, the host in the message, and that the password is nowhere in its output (SV-07.7).
4. Until part 3, a reachable PostgreSQL database answers the binary with "PostgreSQL support is not finished in this build." and exit 1 after connecting; tests cannot reach one locally, so no test depends on it. `main.rs` picks the opener by `DatabaseLocation`; the SQLite path is unchanged.
5. The startup line (SV-07.8): the `listening` event gains `database` (`sqlite` or `postgres`) and `database_address` (the SQLite file's path, or the PostgreSQL URL with any password replaced by `***`, built by one function `redacted_database_address`). Tests: a unit test on that function for `postgres://user:<password>@host:5432/db` (and `postgresql://`, a URL with no password, one with an escaped password), and a binary test that the SQLite startup line carries `database` `sqlite` and the file path. The PostgreSQL startup line itself is checked in part 4's CI run.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `src/config.rs`, `config.example.toml`, `src/main.rs`, `src/infrastructure/db/{mod.rs, sqlite.rs, postgres.rs}` (the opener only), `tests/settings.rs`, `tests/binary.rs` or a new `tests/database_choice.rs`, tests that build `Settings` (a new field), `Cargo.lock`, this plan's README.

1. The URL check and `DatabaseLocation` (fact 1), the connect seconds setting (fact 2).
2. The PostgreSQL opener with its wait (fact 3) and the temporary stop (fact 4).
3. The startup line fields and the redaction (fact 5).
4. Tests, each with `// AC:` above it: `SV-07.2` (unset, `sqlite://`, `postgres://`, `postgresql://` accepted; `mysql://x` and `file.db` stop with exit 2 naming the setting), `SV-07.7` (fact 3), `SV-07.8` (fact 5).

## Steps

1. `git pull` on `feat/server-postgres`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, `bun scripts/ci/exact-crate-pins.ts`, then `cargo clean`.
3. Commit (`feat:[#269] ...`, `test:[#269] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-07.2, SV-07.7 and SV-07.8 tests pass in CI on all three operating systems and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (`DatabaseLocation`, the opener's API for part 3, the redaction function, the new setting).
