# Part 1: Public and private on the server

## Goal

The owner makes a diagram public or private with a request, and a share id reads its saved document without a session.

## Read first

1. This plan's README.
2. SH-01 and SH-02.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), D21 in `docs/plans/04-decisions.md`, Server in `docs/plans/10-architecture.md`.
3. The files the Code section names.

## Known facts

- `features/diagrams/` and `features/versions/` are the pattern: thin handlers, rules in `service.rs`, a repository port with an adapter for each database, a migration for each (the last is `0008`).
- SV-06.6 answers 404 to another user's diagram on every method; SV-06.2 answers the document's own bytes with its revision as `ETag`.
- Random bytes and their URL-safe text are made for sessions already (`features/auth/`).

## Code

Files: `crates/dbtablesketch-server/src/features/` (`sharing/` new, `diagrams/`), `infrastructure/`, `migrations/*/0009_diagram_sharing.sql`, `routes.rs`, `error.rs`, `tests/sharing.rs` (new), the server's section of `docs/plans/09-core-interface.md`.

1. **The columns**: visibility and a unique share id, null while private; every diagram there is private.
2. **`PUT /api/diagrams/{id}/visibility`** and **`POST /api/diagrams/{id}/share-link`** as SH-01.1 and SH-02.4 say. Two requests at once give one share id. Neither changes the revision nor `updated_at`.
3. **The owner's answers** (`GET` of one and the list) gain `visibility`; one diagram also `share_id`.
4. **`GET /api/shared/{share_id}`** without a session: the document as saved, `revision`, `updated_at`, an `ETag` and 304 to a matching `If-None-Match`; 404 the same for every id that opens nothing.
5. **Deleting** takes the share id along.
6. **Tests**: every criterion with two users and signed out, the bytes, the timing of nothing but the rules, a share id in no log line.

## Steps

1. `git pull` on `feat/sharing`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SH-01.1 to SH-01.4 and SH-01.8 have Rust tests on both databases (SH-01.8 but for its image).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No answer to a stranger names the owner.
- Tick this part in README Status and rewrite README Handoff.
