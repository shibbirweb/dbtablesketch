# Part 4: diagram thumbnails

## Goal

`PUT /api/diagrams/{diagram_id}/thumbnail?revision=<n>` (an `image/webp` body of at most 256 KiB; 415, 413, 409 `thumbnail_outdated` for an older revision) and `GET /api/diagrams/{diagram_id}/thumbnail` (`Content-Type: image/webp`, 404 `not_found` without one), in a `diagram_thumbnails` table of its own (D3) deleted with the diagram; the list's `thumbnail_revision` from it.

## Read first

1. This plan's README (Rules, Decisions D3, D5, D7, D8, Handoff: part 3's list).
2. `docs/plans/acceptance/07-platform.md`, SV-06.13 and SV-06.14; `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-01.6 and DM-01.7 (context only: the editor's upload and the dashboard's image are later tasks).
3. `crates/dbtablesketch-server/src/features/diagrams/{repository.rs, routes.rs, handlers.rs, dto.rs}` and `service.rs` (the owner checks and `DIAGRAM_NOT_FOUND_MESSAGE`).
4. `crates/dbtablesketch-server/src/infrastructure/db/{sqlite.rs, postgres.rs}`: each `DiagramRepository` impl (`save` as the conditional write pattern, `list` with its literal `thumbnail_revision: None`), and `mod.rs`'s `DiagramListRow`.
5. `crates/dbtablesketch-server/src/error.rs` (the variants part 2 added, `BodyTooLarge`).
6. `crates/dbtablesketch-server/tests/diagram_api.rs` lines 1 to 120 (signed-in requests, the fixture, two users).

## Known facts

1. Checked 2026-12-16 on `d3e0250`: `diagram_routes()` puts one `DefaultBodyLimit::max(DIAGRAM_BODY_LIMIT_BYTES)` layer (32 MiB) on every diagram route; handlers take `Result<Bytes, BytesRejection>` and map it with `body_rejection_error` (413 `body_too_large`). A limit set on one route's `MethodRouter` (`put(upload).layer(DefaultBodyLimit::max(...))`) sits closer to the handler than the router's, so it is the one that counts; a test proves 256 KiB and one byte more gives 413.
2. D3: `diagram_thumbnails` is migration `0006_diagram_thumbnails.sql` in both folders: `diagram_id TEXT PRIMARY KEY REFERENCES diagrams(id) ON DELETE CASCADE`, `revision` (`INTEGER` on SQLite, `BIGINT` on PostgreSQL), `image` (`BLOB` on SQLite, `BYTEA` on PostgreSQL), `updated_at TEXT`. One row per diagram: a newer upload replaces it.
3. SV-06.13's race: the write is one statement, `INSERT ... ON CONFLICT (diagram_id) DO UPDATE SET revision = excluded.revision, image = excluded.image, updated_at = excluded.updated_at WHERE diagram_thumbnails.revision <= excluded.revision` (the same on both databases). No row changed means a newer thumbnail is stored: 409 `thumbnail_outdated`, the stored one kept. An upload for the revision already stored replaces it (the same revision rendered again).
4. The owner check comes first (the diagram is the owner's, else 404 `not_found` with part 2's message), then the content type, then the size, then the revision. A `revision` above the diagram's current revision, missing or not a whole number answers 422 `invalid_fields` with the field `revision` (`thumbnail_revision_invalid`), recorded as a decision.
5. The content type is `image/webp`, compared without parameters and case; anything else, or none, answers 415 with the code `unsupported_media_type` ("Thumbnails must be WebP images."). The server never decodes the image.
6. `GET /api/diagrams/{diagram_id}/thumbnail` answers the bytes with `Content-Type: image/webp` and `Cache-Control: private, no-cache` (the dashboard adds the revision to the URL to load a newer one, DM-01.7); 404 `not_found` when the diagram is not the user's or has no thumbnail.
7. CodeQL flags user ids in format strings and assert messages (part 1); label test cases with fixed text.

## Code

Files: `migrations/sqlite/0006_diagram_thumbnails.sql`, `migrations/postgres/0006_diagram_thumbnails.sql`, `src/error.rs`, `src/features/diagrams/{repository.rs, service.rs, handlers.rs, dto.rs, routes.rs}`, `src/infrastructure/db/{sqlite.rs, postgres.rs}`, new `tests/diagram_thumbnails.rs`, `tests/diagram_repository.rs` (the new methods), `scripts/ci/server-tests-on-both-databases.ts` (`diagram_thumbnails` in `databaseTestFiles`), this plan's README.

1. `AppError::UnsupportedMediaType` (415 `unsupported_media_type`) and `AppError::ThumbnailOutdated { stored_revision: i64 }` (409 `thumbnail_outdated`, "A thumbnail of a newer revision is already stored.", with `"revision"` in the error object as `RevisionConflict` has).
2. `DiagramRepository` gains:

   ```rust
   pub enum ThumbnailOutcome { Saved, Outdated { stored_revision: i64 }, NotFound }
   /// Stores the image as the thumbnail of `revision` unless a newer one is stored (one statement).
   async fn save_thumbnail(&self, owner_user_id: &str, diagram_id: &str, revision: i64, image: Vec<u8>, updated_at: OffsetDateTime) -> Result<ThumbnailOutcome, AppError>;
   /// The stored image of the owner's diagram, `None` when the diagram is not theirs or has none.
   async fn find_thumbnail(&self, owner_user_id: &str, diagram_id: &str) -> Result<Option<Vec<u8>>, AppError>;
   ```

   The owner check inside the adapter's statements (a join or `EXISTS` on `diagrams` with `owner_user_id`), so another user's diagram is `NotFound` and `None`. `list` fills `thumbnail_revision` from the new table (`LEFT JOIN` or a subquery).
3. `DiagramService::save_thumbnail(owner, diagram_id, revision, content_type, image)` (facts 4, 5: the revision checked against the diagram's current revision from `find`) and `find_thumbnail(owner, diagram_id)`. Handlers `upload_thumbnail` (204) and `read_thumbnail` (200 with the headers of fact 6). Route `/diagrams/{diagram_id}/thumbnail` with `put(upload_thumbnail).layer(DefaultBodyLimit::max(THUMBNAIL_BODY_LIMIT_BYTES)).get(read_thumbnail)`, `THUMBNAIL_BODY_LIMIT_BYTES = 256 * 1024`.
4. `tests/diagram_thumbnails.rs` (`// AC:` above each; small fake WebP bytes, never decoded):
   - SV-06.13: upload for revision 1 gives 204 and the list's `thumbnail_revision` 1; `image/png` and no content type give 415; 256 KiB is taken and 256 KiB and one byte gives 413 `body_too_large`; after a save to revision 2 and an upload for 2, an upload for 1 gives 409 `thumbnail_outdated` with `revision` 2 and `GET` still answers the revision 2 image; a revision above the diagram's gives 422.
   - SV-06.14: `GET` answers the stored bytes with `Content-Type: image/webp`; a diagram without one gives 404 `not_found`; another user's diagram id gives 404 to `PUT` and `GET` with the same body as a missing id; `DELETE` of the diagram leaves no row in `diagram_thumbnails` (`count`) and `GET` gives 404.

## Steps

1. `git pull` on `feat/server-storage`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked` (once on SQLite and once with `DBTABLESKETCH_TEST_DATABASE_URL` at the laptop's PostgreSQL 17, never printing its password), `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-06.13 and SV-06.14 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
