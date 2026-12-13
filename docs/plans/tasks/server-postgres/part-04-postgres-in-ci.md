# Part 4: the PostgreSQL CI run and one test list on both databases (SV-07.5)

## Goal

A CI job runs the server's tests a second time with a PostgreSQL service container on the oldest major version PostgreSQL still supports (15 on 2026-12-13, check the PostgreSQL versioning page) and `DBTABLESKETCH_TEST_DATABASE_URL` set; a check compares the SQLite run's and the PostgreSQL run's lists of repository and API tests and fails when one has a test the other lacks (SV-07.5); the PostgreSQL halves of SV-07.3 and SV-07.8 run there; the `CHANGELOG.md` line; the pull request ready with its description.

## Read first

1. This plan's README (Rules, Decisions D1 to D5, Handoff: part 3's helper and `SQLITE_ONLY_TESTS`).
2. `docs/plans/acceptance/07-platform.md`, SV-07.5 only (line 225).
3. `.github/workflows/ci.yml`: the `rust` job (lines 47 to 145, the pattern for the toolchain, cache, nextest and JUnit upload), the `sql` job's PostgreSQL service (lines 522 to 570), `acceptance` (270 to 317) and `passed` (571 to the end).
4. `.config/nextest.toml` (the `ci` profile writes `target/nextest/ci/rust-junit.xml`).
5. `crates/dbtablesketch-server/tests/common/test_database.rs` (lines 1 to 130: the variable, `SQLITE_ONLY_TESTS`, `test_database`).
6. `scripts/ci/crate-licenses.ts` and its test, only as the pattern for a Bun check script with a `.test.ts` next to it; `scripts/ci/workflow-gates.ts` lines 1 to 40 (every job must be in `passed`'s `needs` and have no job-level `if`).

## Known facts

1. Both runs write JUnit with `cargo nextest --profile ci`. Each run is a separate job, so the PostgreSQL run's report lands in an artifact of its own (`junit-server-postgres`), and `acceptance` downloads every `junit-*` artifact into a folder each (`test-reports/artifacts/<artifact>/`). Its file is `rust-junit.xml`, so `scripts/acceptance.ts` counts it as the rust suite; a test name in both reports is fine there (a criterion passes when any result passed). The new job is added to `acceptance`'s and `passed`'s `needs`.
2. The SQLite run and the PostgreSQL run run the same test binaries, so their JUnit lists of names are equal by construction. SV-07.5's "a test that runs on only one database fails the check" therefore means two checks: (a) the server test names in both reports are the same set and every one passed in both (catches a filter, a skip or a failure on one side), and (b) in the PostgreSQL run, every test of the server's database test files that is not in `SQLITE_ONLY_TESTS` really opened a PostgreSQL database (catches a new test that opens SQLite directly and so runs on SQLite twice).
3. For (b), `test_database` writes a record line when `DBTABLESKETCH_TEST_DATABASE_RECORD` names a file: the test's full name and the database kind, appended (one line per open, `O_APPEND` writes from parallel processes are fine at this size). The `test_name` argument is a label, not the test's name: take the real name from the running test (`std::thread::current().name()`: libtest names the test thread after the test, and `#[tokio::test]`'s default current-thread runtime runs the body on it; nextest runs one test per process; verify both locally and record the source). Record as `file::test_name` in the same form as `SQLITE_ONLY_TESTS` (the test binary name plus the thread name).
4. The database test files are the ones whose tests open a real database: `setup.rs`, `sessions.rs`, `guards.rs`, `sign_in_limit.rs`, `secrets.rs`, `reset_password.rs`, `migrations.rs`, `binary.rs`, `first_run.rs`, `database_choice.rs`. Tests in them that open no database at all (for example `database_choice.rs`'s PostgreSQL picks and SV-07.7's unreachable host, if they never get a connection) go into a second list beside `SQLITE_ONLY_TESTS`, `TESTS_WITHOUT_A_DATABASE`, with a reason comment each. Files whose tests use only fakes (`app.rs`, `health.rs`, `router.rs`, `settings.rs`, `test_database.rs`) are not database test files; the check names this list of files and fails on a test file it does not know (a new file must be placed in one list or the other).
5. The service password must not be a word that appears in normal output: `postgres` is the user name and the URL scheme, so `secrets.rs`, `reset_password.rs`, `migrations.rs` and `binary.rs` would find it in every line. Use a distinct value, for example `POSTGRES_PASSWORD: server-tests-${{ github.run_id }}`, the same in the service `env` and the job's `DBTABLESKETCH_TEST_DATABASE_URL` (`postgres://postgres:server-tests-${{ github.run_id }}@localhost:5432/postgres`). The `sql` job's literal `postgres` stays as it is (it checks no output).
6. PostgreSQL 15 is the oldest major still supported on 2026-12-14 (its end of life is November 2027 on the PostgreSQL versioning page; verify and record the source in the Handoff). The image `postgres:15`, health options as the `sql` job's.
7. The job is a no-op when Rust did not change, like `rust`: `runs-on: ubuntu-latest` always, every step `if: needs.changes.outputs.rust == 'true'`, one echo step otherwise (no job-level `if`, `workflow-gates.ts`). Service containers start even on a no-op run; that is accepted (the `sql` job does the same).
8. The check (a) needs both reports, so it runs in `acceptance` after the artifacts are downloaded. When neither report exists (no Rust change) it passes with a line saying so; when only one exists it fails.

## Code

Files: `.github/workflows/ci.yml`, `crates/dbtablesketch-server/tests/common/test_database.rs`, new `scripts/ci/server-tests-on-both-databases.ts` and `scripts/ci/server-tests-on-both-databases.test.ts`, `CHANGELOG.md`, this plan's README.

1. `test_database.rs`: `pub const TEST_DATABASE_RECORD_VARIABLE: &str = "DBTABLESKETCH_TEST_DATABASE_RECORD";`, `pub const TESTS_WITHOUT_A_DATABASE: &[&str]` (fact 4), and in `test_database` after the database opens: `record_test_database(kind)`, which does nothing when the variable is unset and otherwise appends `<binary>::<thread name>\t<sqlite|postgres>\n`. The binary name from `std::env::current_exe()`'s file stem without cargo's `-<hash>` suffix (check a real name locally). A unit test in `tests/test_database.rs` that the record line has this form.
2. `scripts/ci/server-tests-on-both-databases.ts`, run as `bun scripts/ci/server-tests-on-both-databases.ts --sqlite <rust-junit.xml> --postgres <rust-junit.xml> --record <file>`:
   - `serverTestNames(xml)`: the test cases of package `dbtablesketch-server` from a nextest JUnit report (read how nextest names the suite and case in a real report first: run `cargo nextest run -p dbtablesketch-server --profile ci` once locally and look at `target/nextest/ci/rust-junit.xml`), with passed or not. Reuse `junitResults` from `scripts/acceptance.ts` if its shape fits.
   - `rustStringList(source, constantName)`: the strings of `SQLITE_ONLY_TESTS` and `TESTS_WITHOUT_A_DATABASE`, read from `test_database.rs` (one source of truth).
   - `bothDatabaseProblems({ sqliteResults, postgresResults, records, sqliteOnly, withoutDatabase, databaseTestFiles, otherTestFiles })` returning readable messages: a name in one report and not the other; a test that failed or was skipped in either; a test of a database test file in the PostgreSQL run that is in neither list and has no `postgres` record; a listed name that no longer exists; a server test file in neither file list. Pure function, so the `.test.ts` covers each message with small inline reports.
   - Exit 0 with `No Rust changes: neither report exists.` when both reports are missing; exit 1 when one is missing.
3. `ci.yml`, a new job after `server-e2e`:

```yaml
  # The server's tests a second time on PostgreSQL (SV-07.5, D6): the oldest major version still
  # supported, each test on a database of its own; the record file lists which database each opened.
  server-postgres:
    name: server tests (PostgreSQL 15)
    needs: changes
    runs-on: ubuntu-latest
    services:
      database:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: server-tests-${{ github.run_id }}
        ports: ["5432:5432"]
        options: --health-cmd "pg_isready --username=postgres" --health-interval 5s --health-timeout 5s --health-retries 30
    steps: # no-op echo, checkout, rustup toolchain install, rust-cache, nextest as in `rust`, then:
      - name: Server tests on PostgreSQL 15 with a JUnit report (SV-07.5)
        run: cargo nextest run --locked --profile ci -p dbtablesketch-server
        env:
          DBTABLESKETCH_TEST_DATABASE_URL: postgres://postgres:server-tests-${{ github.run_id }}@localhost:5432/postgres
          DBTABLESKETCH_TEST_DATABASE_RECORD: ${{ runner.temp }}/test-databases.txt
      # copy the record next to the report, then upload both as junit-server-postgres (if: always())
```

   In `acceptance`, after the download step: `bun scripts/ci/server-tests-on-both-databases.ts --sqlite test-reports/artifacts/junit-rust/rust-junit.xml --postgres test-reports/artifacts/junit-server-postgres/rust-junit.xml --record test-reports/artifacts/junit-server-postgres/test-databases.txt`. Add `server-postgres` to `acceptance`'s and `passed`'s `needs`. The Linux `rust` job keeps its full run on SQLite (the SQLite half); nothing else in it changes.
4. `CHANGELOG.md` under `## [Unreleased]`, for users: the server keeps its data in SQLite in the data folder by default, or in PostgreSQL 15 or later when `DBTABLESKETCH_DATABASE_URL` names one (`DBTABLESKETCH_DATABASE_CONNECT_SECONDS` for the wait at startup).
5. The pull request: description (what SV-07 adds, the criteria now tested: SV-07.1 to SV-07.5, SV-07.7, SV-07.8; SV-07.6 in SV-06's task, D2; a test plan as plain bullets), then `gh pr ready 735`. Handoff says the new job `server tests (PostgreSQL 15)` was added, so the adviser runs `sync-required-checks.ts`.

## Steps

1. `git pull` on `feat/server-postgres`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-07.5 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
