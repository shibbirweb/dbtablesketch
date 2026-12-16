# Part 3: the diagram list, a restart, and 50 saves at once on SQLite

## Goal

`GET /api/diagrams` with `id`, `name`, `description`, `dialect`, `revision`, `table_count`, `created_at`, `updated_at`, `thumbnail_revision` (null until part 4) and `is_favorite` (from a new, empty `diagram_favorites` table, D3), never the documents; the Rust half of SV-06.8 (a new `AppState` on the same SQLite file gives the same bytes); SV-07.6 (50 saves of different diagrams at the same time on SQLite all answer 200).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-06.6, SV-06.8 (the Rust half), SV-06.12 and SV-07.6.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. SV-06.12's fixture has 7 tables and a description; SV-07.6 is listed in `SQLITE_ONLY_TESTS` (D1).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-storage`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked` (once on SQLite and once with `DBTABLESKETCH_TEST_DATABASE_URL` at the laptop's PostgreSQL 17, never printing its password), `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-06.6, SV-06.12 and SV-07.6 (and the Rust half of SV-06.8) tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
