# Part 2: two migration folders, applied in transactions, newer databases refused (SV-07.1, SV-07.3, SV-07.4)

## Goal

`migrations/postgres/` holds the same versions and names as `migrations/sqlite/` (users, user names, sessions) written for PostgreSQL, and a test fails when one folder has a migration the other lacks (SV-07.4); each migration runs in a transaction, a second start applies none, and a database migrated by a newer version stops the binary with a message naming the newest migration it knows (SV-07.3); the SQLite file is created in WAL mode with every migration applied, read back with `PRAGMA journal_mode` and the applied list (SV-07.1).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-07.1, SV-07.3 and SV-07.4 only.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. sqlx's migrator records applied versions in `_sqlx_migrations` and refuses a database with a version it does not know only when told to (check `Migrator::set_ignore_missing(false)`, the default, and what error it gives); the stop message must name the newest migration the binary has (version and name). PostgreSQL types for the same columns: `TEXT` ids and times as in SQLite, or `timestamptz` (recorded; the ports' times must round-trip the same on both). SV-07.3's PostgreSQL half runs in part 4's CI job.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/server-postgres`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-07.1, SV-07.3 and SV-07.4 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
