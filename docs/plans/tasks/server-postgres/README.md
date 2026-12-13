# server-postgres SQLite by default, PostgreSQL optional (#269, SV-07)

SV-07: the server's app database is SQLite in the data folder by default and PostgreSQL when `DBTABLESKETCH_DATABASE_URL` says so, both through SQLx behind the same repository ports. It covers SV-07.1 to SV-07.5, SV-07.7 and SV-07.8 in `docs/plans/acceptance/07-platform.md`: picking the database, the connect wait for PostgreSQL, the startup line naming the database without its password, two migration folders with the same versions, migrations in transactions and a newer database refused, the PostgreSQL adapters for every port, and one test list run on both databases in CI. SV-07.6 (50 diagram saves at the same time on SQLite) needs SV-06's saves, so its test is written in SV-06's task (D2).

Decision D6 in `docs/plans/04-decisions.md` settles the shape: `DBTABLESKETCH_DATABASE_URL` (`postgres://` or `postgresql://` for PostgreSQL, `sqlite://<path>` for a SQLite file elsewhere, unset for `dbtablesketch.sqlite3` in the data folder), `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` (default 30), `migrations/sqlite/` and `migrations/postgres/` with the same versions and names, documents stored as text in both, the second CI run on the oldest PostgreSQL major still supported (15 on 2026-12-12, verify). The server so far: `docs/plans/archive/rust-server/` (SV-01) and `docs/plans/archive/server-accounts/` (SV-03, SV-04; its D4 and the ports in `src/features/`).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue server-postgres part N from docs/plans/tasks/server-postgres/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/server-postgres` (the only feature worktree) | 2026-12-13 |
| Branch | `feat/server-postgres` from `origin/develop` at `e726600`; each part pulls it first | 2026-12-13 |
| Commits | `<type>:[#269] summary` | 2026-12-13 |
| Pull request | #735 (draft; part 4 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #269 (SV-07, the feature); part sub-issues #731 to #734 (label `part`) | 2026-12-13 |
| Criteria | SV-07.1 to SV-07.5, SV-07.7, SV-07.8 (tests name them; the adviser ticks them at the fold); SV-07.6 in SV-06's task (D2) | 2026-12-13 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/server-postgres`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 31 runs, 32 once part 4 adds its job) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1 (the 1 MiB import at about 1,100 ms on a slower runner kind), RL-09.2, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and the core's auto layout timing test on macOS. A part that adds or renames a CI job says so in Handoff: the adviser runs `sync-required-checks.ts` once the pull request's checks pass.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The server's layers as before (`10-architecture.md`, Server patterns): handlers and services know no SQL and no database kind; SQL only in `infrastructure/db/`; every port has a SQLite and a PostgreSQL adapter with the same behavior; `AppState` holds `Arc<dyn ...>` ports and does not care which database is behind them.
- Never edit an applied migration; add numbered files, the same version and name in both folders.
- Every new setting is one more `SettingDefinition` with its flag, variable, file key, `--help` text and `config.example.toml` block (SV-01.7's tests enforce it).
- Dependencies pinned `=x.y.z`, only the features needed, `scripts/ci/crate-licenses.ts` passes. sqlx gains `postgres` (and keeps `sqlite-bundled`).
- Database passwords never appear in a log line, an error message, a response or test output (SV-07.7, SV-07.8); test passwords built at run time (the server-accounts plan's D8: CodeQL flags literals in tests).
- The rust job runs on Linux, macOS and Windows without PostgreSQL: tests that need PostgreSQL run only when `DBTABLESKETCH_TEST_DATABASE_URL` is set (part 3), and never fail for its absence.
- Rust tests name criteria with `// AC: <ID>` above `#[test]` or `#[tokio::test]`.
- No user-visible change until part 4: it adds the `CHANGELOG.md` line. Never run Playwright locally. Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`.
- Never read a file through a path with a glob or `..` outside the worktree. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/server-postgres/`.

## Shared result files

- `crates/dbtablesketch-server/config.example.toml`: each part that adds a setting adds it here (SV-01.7).
- `crates/dbtablesketch-server/migrations/sqlite/` and `migrations/postgres/`: the same versions and names (SV-07.4).

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-picking-the-database.md` | opus | #731 | `DBTABLESKETCH_DATABASE_URL` picking SQLite or PostgreSQL (any other value stops the binary), `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` with the connect wait, and the startup line naming the database with its password hidden (SV-07.2, SV-07.7, SV-07.8) |
| 2 | `part-02-migrations.md` | opus | #732 | `migrations/postgres/` mirroring `migrations/sqlite/`, each migration in a transaction, a second start applying none, a newer database refused, and the SQLite file's WAL and migration list checked (SV-07.1, SV-07.3, SV-07.4) |
| 3 | `part-03-postgres-adapters.md` | opus | #733 | A PostgreSQL adapter for every port (health, setup state, users, sessions) and the server tests able to run on either database from one list, chosen by `DBTABLESKETCH_TEST_DATABASE_URL` |
| 4 | `part-04-postgres-in-ci.md` | opus | #734 | The CI job that runs the server tests a second time against a PostgreSQL 15 service container, a check that every repository and API test ran on both, the CHANGELOG line and the pull request ready (SV-07.5) |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 Picking the database (SV-07.2, SV-07.7, SV-07.8), 2026-12-13
- [ ] Part 2 Migrations (SV-07.1, SV-07.3, SV-07.4)
- [ ] Part 3 PostgreSQL adapters
- [ ] Part 4 PostgreSQL in CI (SV-07.5)

## Decisions

- D1 (2026-12-13, adviser): SV-07 comes before SV-06 (`PROGRESS.md` Next up 2), so the migrations SV-06 and later add are written for both databases from the start (D6).
- D2 (2026-12-13, adviser): SV-07.6 (50 diagram saves at the same time on SQLite, through a busy timeout and one writer connection) needs SV-06's save endpoint, so its test is written in SV-06's task and ticked at that fold; this task keeps the writer and busy timeout SV-01 built.
- D3 (2026-12-13, adviser): PostgreSQL gets adapters of its own (`infrastructure/db/postgres.rs`) implementing the same ports, not sqlx's `Any` driver: the two databases differ in placeholders, types and conflict handling, and typed pools keep each adapter's SQL checked against its own database by the tests.

## Handoff

- Done: part 1. `DBTABLESKETCH_DATABASE_URL` takes `sqlite://<path>`, `postgres://` or `postgresql://` (anything else: exit 2 naming the setting, the value shown with its password as `***`); `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` (`--database-connect-seconds`, key `database_connect_seconds`, default 30, 1 or more) in `config.rs`, `--help` and `config.example.toml`; the PostgreSQL opener waits and then exits 1 naming the host; a reachable PostgreSQL stops with "PostgreSQL support is not finished in this build." (`POSTGRES_NOT_FINISHED_MESSAGE` in `main.rs`); the startup line has `database` and `database_address`. sqlx gained `postgres` (`Cargo.lock`: one line). Tests: `tests/database_choice.rs` (SV-07.2, SV-07.7), the SV-07.8 unit tests in `src/infrastructure/db/mod.rs`, `sv_07_8_the_startup_line_names_the_sqlite_database_and_its_file` in `tests/binary.rs`. fmt, clippy and `cargo test -p dbtablesketch-server` pass locally; CI on `c0a9778`: all 31 check runs passed (rust on Linux, macOS and Windows, CodeQL too).
- API for part 3 (`infrastructure/db/mod.rs`): `DatabaseLocation::{SqliteFile(PathBuf), Postgres(PostgresUrl)}` with `from_settings(&Settings)`, `kind()` (`"sqlite"` or `"postgres"`) and `address()`; `PostgresUrl::value()` (its `Debug` is redacted); `is_postgres_url`, `POSTGRES_URL_PREFIXES`, `redacted_database_address(&str) -> String`, `HIDDEN_PASSWORD`. `postgres.rs`: `open_postgres_database(&PostgresUrl, Duration) -> Result<PostgresDatabase, DatabaseError>` (connect only, no migrations yet), `PostgresDatabase::{pool(), close()}`. `DatabaseError` (still in `sqlite.rs`) gained `InvalidPostgresUrl` and `Unreachable { host, wait_seconds, reason }`. `main.rs` opens through `open_app_database(&Settings) -> Result<SqliteDatabase, String>`: part 3 changes its return to the state's ports and replaces the temporary stop. `Settings::database_connect_wait()` gives the wait as a `Duration`.
- Changed on the way: `Settings::database_url` is now `Option<SecretSetting>` (so `Debug` hides it); every test that builds `Settings` gained `database_connect_seconds: 30`. The new flag is long enough that clap puts each help text on the line under its flag, so `command()` sets `next_line_help(true)` (the same at any terminal width) and the SV-01.7 help test reads the line under each flag.
- Local `bun run check` fails only on the web typecheck's missing `wasm-modules/core/core.js` (the worktree has no WASM build); this part changed no TypeScript.
- Files: `crates/dbtablesketch-server/{Cargo.toml, config.example.toml, src/config.rs, src/main.rs, src/infrastructure/db/{mod.rs, sqlite.rs, postgres.rs}, tests/{database_choice.rs, binary.rs, settings.rs, first_run.rs, guards.rs, reset_password.rs, secrets.rs, sessions.rs, setup.rs, sign_in_limit.rs}}`, `Cargo.lock`. No CI job added or renamed.
- Left: parts 2 to 4.
- Decisions: D1 to D3.
- Open questions: none.
