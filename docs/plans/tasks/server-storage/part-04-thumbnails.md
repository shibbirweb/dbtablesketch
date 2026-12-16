# Part 4: diagram thumbnails

## Goal

`PUT /api/diagrams/{diagram_id}/thumbnail?revision=<n>` (an `image/webp` body of at most 256 KiB; 415, 413, 409 `thumbnail_outdated` for an older revision) and `GET /api/diagrams/{diagram_id}/thumbnail` (`Content-Type: image/webp`, 404 `not_found` without one), in a `diagram_thumbnails` table of its own (D3) deleted with the diagram; the list's `thumbnail_revision` from it.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-06.13 and SV-06.14.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The image is stored as bytes (`BLOB` on SQLite, `BYTEA` on PostgreSQL); the server checks the content type and size, never decodes the image.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/server-storage`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked` (once on SQLite and once with `DBTABLESKETCH_TEST_DATABASE_URL` at the laptop's PostgreSQL 17, never printing its password), `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-06.13 and SV-06.14 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
