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
- [x] Part 2 Migrations (SV-07.1, SV-07.3, SV-07.4), 2026-12-14
- [x] Part 3 PostgreSQL adapters, 2026-12-14
- [ ] Part 4 PostgreSQL in CI (SV-07.5)

## Decisions

- D1 (2026-12-13, adviser): SV-07 comes before SV-06 (`PROGRESS.md` Next up 2), so the migrations SV-06 and later add are written for both databases from the start (D6).
- D2 (2026-12-13, adviser): SV-07.6 (50 diagram saves at the same time on SQLite, through a busy timeout and one writer connection) needs SV-06's save endpoint, so its test is written in SV-06's task and ticked at that fold; this task keeps the writer and busy timeout SV-01 built.
- D3 (2026-12-13, adviser): PostgreSQL gets adapters of its own (`infrastructure/db/postgres.rs`) implementing the same ports, not sqlx's `Any` driver: the two databases differ in placeholders, types and conflict handling, and typed pools keep each adapter's SQL checked against its own database by the tests.
- D4 (2026-12-14, part 3): the first user on PostgreSQL takes `LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE` in the same transaction as its `INSERT ... WHERE NOT EXISTS` (that mode conflicts with itself, so a second setup waits for the first to commit, then its insert sees the user), not an advisory lock: the lock is named by the table it guards and ends with the transaction.
- D5 (2026-12-14, part 3): database-specific tests are listed in one constant, `SQLITE_ONLY_TESTS` in `tests/common/test_database.rs` (`file::test_name`), rather than renamed with a prefix, so the criteria's test names stay as they are. Every other test that opens a real database goes through `test_database`.

## Handoff

- Done: part 3. `PostgresDatabase` (`infrastructure/db/postgres.rs`) implements `HealthCheck`, `SetupState`, `UserRepository` and `SessionRepository` with the SQLite adapter's SQL in `$n` placeholders: email lookups `lower(email) = lower($1)` on the trimmed input, times as RFC 3339 text (`stored_time`, `read_time` moved to `db/mod.rs` for both), the first user under the table lock of D4. `db/mod.rs` has `AppDatabase { health, setup, users, sessions }` (`Arc<dyn ...>` ports, `Clone`, `close()`; private `DatabaseConnections` enum), `From<SqliteDatabase>` and `From<PostgresDatabase>`, and `open_app_database(&Settings) -> Result<AppDatabase, DatabaseError>`. `AppState::with_database(assets, impl Into<AppDatabase>)` and `with_embedded_app(impl Into<AppDatabase>)`. `main.rs` serves and runs `reset-password` on either database through `open_database` (`open_app_database` with the error as text); `POSTGRES_NOT_FINISHED_MESSAGE` is gone.
- Tests on either database: `tests/common/test_database.rs` (re-exported from `common`). `test_database(test_name).await -> TestDatabase` opens SQLite in a fresh data folder, or, when `DBTABLESKETCH_TEST_DATABASE_URL` is a `postgres://` URL, creates `dbtablesketch_test_<process>_<number>_<nanoseconds>` there (`TEST_DATABASE_NAME_PREFIX`), opens it with `open_postgres_database` (migrations included) and drops it in `Drop` (`DROP DATABASE IF EXISTS ... WITH (FORCE)`, PostgreSQL 13 and later, on a thread of its own). A database left by a killed test is harmless in CI's throwaway container. `TestDatabase` has `settings`, `database: AppDatabase`, `kind()`, `state()`, `address()`, `database_password()`, `binary_environment()` (data folder and URL for the binary), `reopen()`, and `execute`, `count`, `text_rows`, `text` taking SQL with `?` placeholders and text values (numbered `$1` for PostgreSQL). Moved onto it: `setup.rs`, `sessions.rs`, `guards.rs`, `sign_in_limit.rs`, `secrets.rs` (also checks the database password is in no answer or log line), `reset_password.rs` (the binary gets the database through `binary_environment()`), the two SV-07.3 opener tests in `migrations.rs` (the newer database through `open_app_database`), and SV-07.3's binary test. New: `binary.rs` `sv_07_2_the_binary_serves_on_the_test_database_and_names_it_without_its_password` (SV-07.2, SV-07.8: startup line kind and address, health, setup redirect, a setup through the binary, no log line with the password) and `tests/test_database.rs` (the helper's URL and placeholder rules). Tests that stay SQLite-only are listed in `SQLITE_ONLY_TESTS` (D5): the binary's address, signal and warning tests, the SQLite picks in `database_choice.rs`, `first_run.rs`'s file and WAL tests and SV-07.1's first start.
- Local runs: `cargo test -p dbtablesketch-server --locked` 117 passed, 0 failed on SQLite; the same with `DBTABLESKETCH_TEST_DATABASE_URL` at the laptop's PostgreSQL 17 (role `postgres`, which may create databases) 117 passed, 0 failed, and no `dbtablesketch_test_` database left after. fmt, workspace clippy and `crate-licenses.ts` (225 crates) pass; `cargo clean` ran. No CI job added or renamed.
- For part 4: run the server tests a second time with `DBTABLESKETCH_TEST_DATABASE_URL=postgres://<user>:<password>@localhost:5432/postgres` against the PostgreSQL 15 service (the user must be able to create databases; the service's default superuser can). With a password in the URL, `secrets.rs`, `reset_password.rs`, `migrations.rs` and `binary.rs` check it appears in no output. The check that every repository and API test ran on both can compare the two runs' test lists and treat `SQLITE_ONLY_TESTS` as the known exceptions.
- Files: `crates/dbtablesketch-server/src/{infrastructure/db/{mod.rs, postgres.rs, sqlite.rs}, state.rs, main.rs}`, `tests/common/{mod.rs, test_database.rs}`, `tests/{test_database.rs, setup.rs, sessions.rs, guards.rs, sign_in_limit.rs, secrets.rs, reset_password.rs, migrations.rs, binary.rs}`. `Cargo.lock` unchanged.
- CI: `5fa4f4c` failed only `cargo fmt --all --check` in rust (ubuntu-latest) (a `#[expect(dead_code, reason = ...)]` line in `tests/sign_in_limit.rs` that rustfmt splits); fixed in `385d982`, where all 31 check runs passed (rust on Linux, macOS and Windows, every e2e shard, performance and CodeQL among them). This Handoff commit runs CI again.
- Left: part 4.
- Decisions: D1 to D5.
- Open questions: none.
