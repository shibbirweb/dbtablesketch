# Part 4: the PostgreSQL CI run and one test list on both databases (SV-07.5)

## Goal

A CI job runs the server's tests a second time with a PostgreSQL service container on the oldest major version PostgreSQL still supports (15 on 2026-12-13, check the PostgreSQL versioning page) and `DBTABLESKETCH_TEST_DATABASE_URL` set; a check compares the SQLite run's and the PostgreSQL run's lists of repository and API tests and fails when one has a test the other lacks (SV-07.5); the PostgreSQL halves of SV-07.3 and SV-07.8 run there; the `CHANGELOG.md` line; the pull request ready with its description.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-07.5 only.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Both runs write JUnit (`cargo nextest --profile ci`); the check reads both reports, keeps the tests of the files that are repository and API tests (a named list in the check, with database-only tests such as SV-07.1's `PRAGMA` and SV-07.7's unreachable host listed as such), and compares names. The new job is added to `acceptance` and `passed` `needs` and uploads its JUnit as `junit-...`; the adviser syncs the required checks.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/server-postgres`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-07.5 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
