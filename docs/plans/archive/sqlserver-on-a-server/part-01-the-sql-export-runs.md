# Part 1: The SQL export runs on SQL Server

## Goal

CI runs the SQL export of every SQL Server fixture on SQL Server 2022 (DB-15.7).

## Read first

1. This plan's README.
2. `docs/plans/archive/sqlserver-dialect/README.md`, its Handoff (what was never run) and D5, D11, D21, D30 (`grep -n`).
3. The files the Code section names.

## Known facts

- `sql-on-databases.test.ts` has the SQL Server fixtures (`online_shop_sqlserver`, the hard cases, AdventureWorks), skipped without a container; `database-under-test.ts` has the `sqlcmd` command, whose path (`/opt/mssql-tools18/bin`) was never verified.
- The `sql` job's matrix in `ci.yml` is the one list of databases; its service container takes `env` for all of them alike and `options` for the health check. A new matrix entry is a new required check name.
- Microsoft documents the image, its variables (`ACCEPT_EULA`, `MSSQL_SA_PASSWORD`, `MSSQL_PID`) and its tags at mcr.microsoft.com and learn.microsoft.com: check them there. It needs about 2 GB of memory and has no arm64 build.
- The Laravel steps of the job run for every matrix entry, and Laravel has no SQL Server files until part 2: they must skip it, not fail.

## Code

Files: `.github/workflows/ci.yml`, `scripts/ci/` (tests that read the job), `apps/web/src/lib/core/ts-core/export/` (`database-under-test.ts`, `sql-on-databases.test.ts`, `laravel-on-databases.test.ts`, `blueprint-on-databases.test.ts`, the SQL Server dialect), `crates/dbtablesketch-core/src/export/sql/sqlserver_dialect.rs`, the shared fixtures.

1. **The matrix entry** `SQL Server 2022` with dialect `sqlserver`, the image pinned to its 2022 tag, port 1433, a health check through `sqlcmd`, and the license and password variables given to this image only. The password is a test's, made of letters, digits and signs the server asks for.
2. **The runs**: every SQL Server fixture, each in a database of its own, plain and with every option, with its sample rows, and a second time with the drop statements, as the other databases' runs are.
3. **What was never run**, each named in the old Handoff: look at each one's result and write in Handoff what the server said. The two open questions of D11: a `SET NULL` key above a `CASCADE` key as one path, and a circle over `ON UPDATE` only.
4. **Faults**: fixed in both cores with the golden files, and a test of their own where a fixture does not hold them.
5. **The check** `sql (SQL Server 2022)`: when it has passed on the pull request, the adviser makes it a required one; say so in Handoff.

## Steps

1. `git pull` on `feat/sqlserver-on-a-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DB-15.7 has its test, run and passed in CI on SQL Server 2022.
- Handoff says what each statement that was never run did.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `ACCEPT_EULA` stands in `ci.yml` only.
- Tick this part in README Status and rewrite README Handoff.
