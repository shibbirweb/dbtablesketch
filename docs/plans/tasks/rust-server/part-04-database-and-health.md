# Part 4: the app database and health (SV-01.4, SV-01.8)

## Goal

The data folder is created when missing and holds the SQLite app database `dbtablesketch.sqlite3` (WAL mode, a busy timeout, one writer connection), migrated at startup from `migrations/sqlite/` (D3, D4); `GET /api/health` needs no session, works before setup and answers 200 `{"status":"ok","version":"<version>"}` while the database answers a query and 503 `{"status":"unavailable"}` when it does not (SV-01.4); while no user exists, page paths redirect to `/setup` (SV-01.8, the redirect half of SV-03.1).

## Read first

1. This plan's README (Rules, Decisions D2 to D4, Handoff).
2. `docs/plans/04-decisions.md`, D3's rows "Database access" and "Migrations" and D6 (Configuration, Migrations) only.
3. `docs/plans/acceptance/07-platform.md`, SV-01.4, SV-01.8, SV-03.1 and SV-07.1 only.
4. `crates/dbtablesketch-server/src/` (`state.rs`, `routes.rs`, `config.rs`).

## Known facts

1. Detailed by the adviser just before this part starts. Outline: sqlx (exact version, `sqlite` and `runtime-tokio`, `migrate`, no `macros` unless the offline query data is checked in), a `HealthCheck` port (`database_answers() -> bool`) and a `SetupState` port (`has_any_user()`) in `AppState`, SQLite adapters in `infrastructure/db/`, fakes in tests (SV-01.4's 503 with a failing port). The migration `0001_users.sql` (D4). The redirect is a page-path rule next to the embedded app (part 3), `302` or `303` to `/setup`, never for `/api/`, `/_app/` or `/setup` itself.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/rust-server`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke.

## Done when

- When the SV-01.4 and SV-01.8 (router half) tests pass in CI on all three operating systems, and every check on the head commit passes.

## Review before ending

- No SQL outside `infrastructure/db/`; services know no SQL; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the ports, the migration, the database file's settings, what part 5's binary test can check).
