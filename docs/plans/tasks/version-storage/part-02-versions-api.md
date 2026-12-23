# Part 2: Versions API

## Goal

A signed-in user tags, lists, reads and deletes versions of their diagrams over HTTP (VH-01.3, VH-02.2, the server half of VH-02.3 and VH-03.3).

## Read first

1. This plan's README and part 1's Handoff.
2. VH-01.3, VH-02.2, VH-02.3 and VH-03.3 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
3. The files the Code section names.

## Known facts

- `features/diagrams/` has the pattern: `routes.rs`, thin `handlers.rs`, `service.rs`, `dto.rs`; `tests/diagram_api.rs` drives the router.
- `AppError` has `revision_conflict` with the stored revision, and `invalid_fields` with one entry per field.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/version-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every answer the criteria name has a test on the router.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; diagrams save, list and delete as before.
- Tick this part in README Status and rewrite README Handoff.
