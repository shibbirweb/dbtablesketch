# Part 2: Versions API

## Goal

A signed-in user tags, lists, reads and deletes versions of their diagrams over HTTP (VH-01.3, VH-02.2, the server half of VH-02.3 and VH-03.3).

## Read first

1. This plan's README and part 1's Handoff.
2. VH-01.3, VH-02.2, VH-02.3 and VH-03.3 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
3. The files the Code section names.

## Known facts

- `features/diagrams/` has the pattern: `routes.rs`, thin `handlers.rs`, `service.rs` with `FromRef<AppState>`, `dto.rs` with `wire_time`; `tests/diagram_api.rs` drives the router, `tests/guards.rs` checks that endpoints need a session.
- `AppError` has `revision_conflict` with the stored revision, and `invalid_fields` with one `FieldError` per field; the codes are listed at the top of `error.rs`. An unknown diagram answers `not_found` with `DIAGRAM_NOT_FOUND_MESSAGE`.
- A document goes out as raw JSON text (`DiagramBody`), never read and written again.
- `VersionRepository` is in `AppState.versions`; the router tests over fakes have `NoVersionRepository`. `tag` answers no stored entry, and `find_document` only the text.
- A new test file that opens a database goes in `databaseTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`.

## Code

Files, in `crates/dbtablesketch-server/`: `src/features/versions/` new `routes.rs`, `handlers.rs`, `service.rs`, `dto.rs`, and `repository.rs` with both adapters for point 3; `src/routes.rs`; `src/error.rs`; new `tests/version_api.rs`; `tests/guards.rs`; `scripts/ci/server-tests-on-both-databases.ts`; `docs/plans/09-core-interface.md` or the doc that lists the API, where the diagram endpoints are named; this README.

1. **`POST /api/diagrams/{diagram_id}/versions`** with `{ "name", "note", "revision" }`, `note` optional: 201 with `version_id`, `name`, `note`, `revision`, `created_at`, `author` (the user's name). The name is trimmed, 1 to 100 characters; the note is kept as written, at most 2,000; characters are Unicode code points. Breaking a rule answers 422 `invalid_version` with `fields`, as `invalid_fields` has them; a body that is not such an object answers as the other JSON endpoints do; another revision 409 `revision_conflict` with the stored one; 404 `not_found`. The rules are checked before the database is asked, and nothing is stored on a refusal. The body limit is 64 KiB, set on the method.
2. **`GET .../versions`**: 200 with the versions newest first, the same fields, `author` null when that account is gone, no documents; `[]` without versions; 404 for a diagram that is not the user's, the same body as an id that does not exist.
3. **`GET .../versions/{version_id}`** (D7): 200 with the fields of the list and `document` as raw JSON. `find_document` becomes `find` and answers the entry with the text, in one query. 404 `not_found` for an unknown version, a version of another diagram and another user's diagram, all with one body.
4. **`DELETE .../versions/{version_id}`**: 204, then 404 on `GET` and on a second `DELETE`.
5. **Service:** the UUIDv7 from the same crate and way as elsewhere in the server, the time from `Clock`; it knows no HTTP status.
6. **Tests** in `tests/version_api.rs`, on both databases, `// AC:` above each:
   - VH-01.3: 201 with every field; a stale and a future `revision`; name empty, only spaces, 100 and 101 characters (with letters outside ASCII), note 2,000 and 2,001; after each refusal the list is empty;
   - VH-01.5: 20 versions, 50 saves over the API, every document as tagged; deleting the diagram, then 404 on the list and on a version;
   - VH-02.2: the order and the fields, no `document` key; another user's id and an unknown id give the same status and body;
   - VH-02.3: delete, then 404, the other versions still there;
   - VH-03.3: the online shop fixture tagged, the diagram changed and saved, the version's `document` cut from the answer's text equals the fixture's bytes.
   Each endpoint without a session answers 401 (`guards.rs`), and a write from another origin is refused as for diagrams.
7. No CHANGELOG line: nothing in the app shows versions yet.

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
