# Part 2: create, read, save and delete diagrams through the API

## Goal

`POST /api/diagrams`, `GET`, `PUT` and `DELETE /api/diagrams/{diagram_id}` for the signed-in user, in `features/diagrams/` (routes, thin handlers, a service, DTOs): the body read with the core (D4), the list fields taken from it, `diagram_exists`, `revision_conflict` with the stored revision, `not_found` for a missing or another user's diagram, `invalid_document` and `format_too_new`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-06.1 to SV-06.5 and SV-06.7.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The request body size: axum's default body limit is 2 MB; a large diagram's document can be bigger. Pick the limit for the diagram routes from the largest fixture (the 2,000-table performance diagram), record it as a decision, and answer 413 above it.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-storage`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked` (once on SQLite and once with `DBTABLESKETCH_TEST_DATABASE_URL` at the laptop's PostgreSQL 17, never printing its password), `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-06.1 to SV-06.5 and SV-06.7 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
