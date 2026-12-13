# Part 4: the app database and health (SV-01.4, SV-01.8)

## Goal

The data folder is created when missing and holds the SQLite app database `dbtablesketch.sqlite3` (WAL mode, a busy timeout, one writer connection), migrated at startup from `migrations/sqlite/` (D3, D4); `GET /api/health` needs no session, works before setup and answers 200 `{"status":"ok","version":"<version>"}` while the database answers a query and 503 `{"status":"unavailable"}` when it does not (SV-01.4); while no user exists, page paths redirect to `/setup` (SV-01.8, the redirect half of SV-03.1).

## Read first

1. This plan's README (Rules, Decisions D2 to D4, Handoff).
2. `docs/plans/04-decisions.md`, D3's rows "Database access" and "Migrations" and D6 (Configuration, Migrations) only.
3. `docs/plans/acceptance/07-platform.md`, SV-01.4, SV-01.8, SV-03.1 and SV-07.1 only.
4. `crates/dbtablesketch-server/src/` (`state.rs`, `routes.rs`, `config.rs`).

## Known facts

1. Part 3 left `AppState { assets }` with `AppState::with_embedded_app()`, and `routes::serve_page(&state)`, the one function that decides what a page path answers (README Handoff): the redirect goes there, before `index.html`, and `with_embedded_app()` becomes the constructor from the open database plus the embedded app. Tests share `tests/common/mod.rs` (`FixtureBuild`, `fixture_state()`); extend `fixture_state` with the fakes.
2. sqlx (exact version, Rules) with `runtime-tokio`, `sqlite`, `migrate` and `macros` only for `sqlx::migrate!` (no `query!` macros, so no offline query data and no `DATABASE_URL` at build time); `async-trait` (exact) for the ports (`10-architecture.md`); `tokio` moves to `[dependencies]` if part 3 did not move it. The migrations live in `crates/dbtablesketch-server/migrations/sqlite/` and are embedded with `sqlx::migrate!("./migrations/sqlite")`; `0001_users.sql` (D4): `users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`; SV-04 adds what it needs in its own migrations.
3. Opening (D6, SV-07.1's shape, its tests are SV-07's): create the data folder (`std::fs::create_dir_all`) when missing; the file is `database_url`'s `sqlite://<path>` or `<data_dir>/dbtablesketch.sqlite3`; `SqliteConnectOptions` with `create_if_missing(true)`, `journal_mode(Wal)`, `busy_timeout` (5 s, recorded), `foreign_keys(true)`; one writer pool of one connection and a reader pool (a few connections, `read_only(true)`) on the same file (D6: "one writer connection"); run the migrations on the writer before anything listens. Errors name the path (part 5 prints them and exits non-zero).
4. Ports in `AppState` (`Arc<dyn ... + Send + Sync>`, `#[async_trait]`): `HealthCheck::database_answers(&self) -> bool` (a `SELECT 1` on a reader) and `SetupState::has_any_user(&self) -> Result<bool, AppError>` (`SELECT EXISTS (SELECT 1 FROM users)`), with SQLite adapters in `infrastructure/db/` and fakes in the tests (a health check that answers `false` for SV-01.4's 503; a setup state with and without a user). Name the feature folder as `10-architecture.md` does: `features/health/` (routes, handlers) and the setup state under `features/auth/` (`repository.rs`), since first-run setup belongs to auth.
5. `GET /api/health` (SV-01.4): no session, no setup check; 200 `{"status":"ok","version":"<CARGO_PKG_VERSION>"}` when `database_answers()`, else 503 `{"status":"unavailable"}` (not the `AppError` shape: the criterion fixes this body, for Docker's health check, SV-02).
6. The redirect (SV-01.8, SV-03.1's page half): when `has_any_user()` is false, a page path that would serve `index.html` answers a redirect to `/setup` (axum's `Redirect::to`, 303), except `/setup` itself (it serves `index.html`, no loop); `/api/...`, `/_app/...` and other existing files are never redirected. When the check fails (database error), answer the `internal` error, never the app. The API's `setup_required` 409 is SV-03's (D4).
7. SV-01.8's test here runs the router over a real SQLite database in a fresh temporary folder that does not exist yet (`CARGO_TARGET_TMPDIR` plus a unique name): open it as `main` will, then `GET /api/health` answers 200 and `GET /` redirects to `/setup`; with one user inserted, `GET /` serves `index.html`. Part 5's binary test does the same through the real binary.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `migrations/sqlite/0001_users.sql`, `src/infrastructure/mod.rs`, `src/infrastructure/db/{mod.rs, sqlite.rs}`, `src/features/mod.rs`, `src/features/health/{mod.rs, routes.rs, handlers.rs}`, `src/features/auth/{mod.rs, repository.rs}`, `src/state.rs`, `src/routes.rs`, `src/lib.rs`, `tests/health.rs`, `tests/first_run.rs`, `Cargo.lock`, this plan's README.

1. `infrastructure/db/sqlite.rs`: `pub struct SqliteDatabase { writer: SqlitePool, readers: SqlitePool }`, `pub async fn open_sqlite_database(settings: &Settings) -> Result<SqliteDatabase, DatabaseError>` (fact 3), and the two port implementations.
2. `features/health/`: the route and handler (fact 5); `features/auth/repository.rs`: `SetupState`.
3. `state.rs`: `AppState { assets, health: Arc<dyn HealthCheck>, setup: Arc<dyn SetupState> }` and a constructor from an open database plus the embedded app, for `main`.
4. `routes.rs`: the redirect (fact 6) in the page function; `api_routes()` merges the health routes.
5. Tests with `// AC:` above each: `tests/health.rs` `SV-01.4` (200 with the version and no cookie, before any user exists; 503 with the failing fake), `tests/first_run.rs` `SV-01.8` (fact 7) and the `/setup`, `/api/`, `/_app/` exceptions.

## Steps

1. `git pull` on `feat/rust-server`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke.

## Done when

- When the SV-01.4 and SV-01.8 (router half) tests pass in CI on all three operating systems, and every check on the head commit passes.

## Review before ending

- No SQL outside `infrastructure/db/`; services know no SQL; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the ports, the migration, the database file's settings, what part 5's binary test can check).
