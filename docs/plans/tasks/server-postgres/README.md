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
- [x] Part 4 PostgreSQL in CI (SV-07.5), 2026-12-14

## Decisions

- D1 (2026-12-13, adviser): SV-07 comes before SV-06 (`PROGRESS.md` Next up 2), so the migrations SV-06 and later add are written for both databases from the start (D6).
- D2 (2026-12-13, adviser): SV-07.6 (50 diagram saves at the same time on SQLite, through a busy timeout and one writer connection) needs SV-06's save endpoint, so its test is written in SV-06's task and ticked at that fold; this task keeps the writer and busy timeout SV-01 built.
- D3 (2026-12-13, adviser): PostgreSQL gets adapters of its own (`infrastructure/db/postgres.rs`) implementing the same ports, not sqlx's `Any` driver: the two databases differ in placeholders, types and conflict handling, and typed pools keep each adapter's SQL checked against its own database by the tests.
- D4 (2026-12-14, part 3): the first user on PostgreSQL takes `LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE` in the same transaction as its `INSERT ... WHERE NOT EXISTS` (that mode conflicts with itself, so a second setup waits for the first to commit, then its insert sees the user), not an advisory lock: the lock is named by the table it guards and ends with the transaction.
- D5 (2026-12-14, part 3): database-specific tests are listed in one constant, `SQLITE_ONLY_TESTS` in `tests/common/test_database.rs` (`file::test_name`), rather than renamed with a prefix, so the criteria's test names stay as they are. Every other test that opens a real database goes through `test_database`.

- D6 (2026-12-14, part 4): the record names a test by its thread (`std::thread::current().name()`), checked locally under both runners: libtest names each test's thread after the test and nextest 0.9.152 runs one test per process through it, and `#[tokio::test]` runs the body on that thread (`tests/test_database.rs` has a plain and a tokio test of the line). The binary name is the executable's file stem without cargo's 16 hex digit hash. The check compares the server package's suites only (the SQLite report is the rust job's whole workspace run) and treats the library's own unit tests (`lib::...`) as no test file.

## Handoff

- Done: part 4, the last part. CI job `server-postgres`, named `server tests (PostgreSQL 15)` (new: the adviser runs `sync-required-checks.ts` once the pull request's checks pass), runs `cargo nextest run --locked --profile ci -p dbtablesketch-server` against a `postgres:15` service with `DBTABLESKETCH_TEST_DATABASE_URL=postgres://postgres:server-tests-${{ github.run_id }}@localhost:5432/postgres` and `DBTABLESKETCH_TEST_DATABASE_RECORD`, and uploads `rust-junit.xml` plus `test-databases.txt` as `junit-server-postgres`. It is in `acceptance`'s and `passed`'s `needs`, a no-op without Rust changes (`workflow-gates.test.ts` checks it like `rust`). `acceptance` runs `scripts/ci/server-tests-on-both-databases.ts` before the criteria step: same server test names in both reports and each passed in both; every test of a database test file opened PostgreSQL unless it is in `SQLITE_ONLY_TESTS` or `TESTS_WITHOUT_A_DATABASE`; listed names must exist and must not open what their list says they do not; a test file in neither file list fails. No reports (no Rust change): passes with a line; one report: fails.
- `tests/common/test_database.rs`: `TEST_DATABASE_RECORD_VARIABLE`, `TESTS_WITHOUT_A_DATABASE` (15 tests, a reason comment per group, each checked to open no database), `test_database_record_line`, `test_binary_name`, and `test_database` appends a record line after the open (D6). Tests: `tests/test_database.rs` (+3, two named SV-07.5), `scripts/ci/server-tests-on-both-databases.test.ts` (10, `SV-07.5 ...`).
- PostgreSQL 15 is the oldest supported major on 2026-12-14 (15.20, final release November 11, 2027; 14 ended November 12, 2026), source: https://www.postgresql.org/support/versioning/.
- `CHANGELOG.md`: one Added line for SQLite by default, PostgreSQL 15 or later through `DBTABLESKETCH_DATABASE_URL`, the connect wait, migrations and the hidden password.
- Local runs: nextest 0.9.152 on SQLite 120 passed; on the laptop's PostgreSQL 17 with a password in the URL 120 passed and 68 `postgres` record lines; the check on those two reports passes. `cargo test -p dbtablesketch-server` 120 passed; fmt, workspace clippy, `crate-licenses.ts` (225 crates), format:check, lint, `bun test scripts/ci` pass; `cargo clean` ran. `bun run typecheck` fails locally only on the missing `wasm-modules` build (not in this worktree; CI builds it).
- Files: `.github/workflows/ci.yml`, `crates/dbtablesketch-server/tests/{common/test_database.rs, test_database.rs}`, `scripts/ci/{server-tests-on-both-databases.ts, server-tests-on-both-databases.test.ts, workflow-gates.test.ts}`, `CHANGELOG.md`.
- CI: `3c90407` (the part's code commit) passed all 32 check runs, CodeQL and the new `server tests (PostgreSQL 15)` among them (120 tests passed on PostgreSQL 15; `acceptance` printed `120 server tests passed on SQLite and on PostgreSQL, the database tests on each.` and SV-07 7 / 8 criteria tested and passed). This Handoff commit runs CI again. The pull request has its description and is ready for review.
- Left: nothing in this plan. The adviser: `sync-required-checks.ts` for the new job, merge, tick SV-07.1 to SV-07.5, SV-07.7, SV-07.8 (SV-07.6 in SV-06's task, D2), fold.
- Decisions: D1 to D6.
- Open questions: none.
