# Part 2: the public answer and sign-up

## Goal

`GET /api/instance/public` (no session; only `sign_up_open`, D3) and `POST /api/auth/sign-up`: 403 `sign_up_closed` before reading the body while sign-up is off; while it is on, a name, an email and a password (SV-04.10's rule) create a user with the role `member`, sign them in with SV-04.4's cookie and answer 201; 422 field errors; 409 `email_taken` for an existing email compared without case after trimming, counted by SV-04.11's per-address limit.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-05.6 and SV-05.7; `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-01.2 and AC-01.3.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. `users.email` is `UNIQUE COLLATE NOCASE` on SQLite and has a unique `lower(email)` index on PostgreSQL (`server-postgres`), so a second insert of the same email fails at the database: map that to `email_taken` rather than checking first and racing.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server tests (PostgreSQL 15)` job runs the database tests on PostgreSQL) and fix what this part broke.

## Done when

- When the SV-05.6 (API), SV-05.7, AC-01.2 and AC-01.3 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
