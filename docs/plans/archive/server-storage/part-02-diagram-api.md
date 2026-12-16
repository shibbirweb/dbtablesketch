# Part 2: create, read, save and delete diagrams through the API

## Goal

`POST /api/diagrams`, `GET`, `PUT` and `DELETE /api/diagrams/{diagram_id}` for the signed-in user, in `features/diagrams/` (routes, thin handlers, a service, DTOs): the body read with the core (D4), the list fields taken from it, `diagram_exists`, `revision_conflict` with the stored revision, `not_found` for a missing or another user's diagram, `invalid_document` and `format_too_new`.

## Read first

1. This plan's README (Rules, Decisions D2, D4, D5, D6, Handoff: part 1's port).
2. `docs/plans/acceptance/07-platform.md`, SV-06.1 to SV-06.5 and SV-06.7.
3. `crates/dbtablesketch-server/src/features/diagrams/repository.rs` (part 1's port and outcomes).
4. `crates/dbtablesketch-server/src/features/auth/{routes.rs, handlers.rs}` (lines 1 to 80: the handler pattern, `State<Service>`, `CurrentUser`), `session_service.rs` lines 90 to 110 (a service built with `FromRef<AppState>`), `current_user.rs` lines 1 to 50.
5. `crates/dbtablesketch-server/src/error.rs` lines 36 to 179 (`AppError`, codes, statuses, the JSON answer).
6. `crates/dbtablesketch-server/src/routes.rs` lines 40 to 65 (`api_routes`).
7. `crates/dbtablesketch-core/src/file_format/read.rs` lines 1 to 60 (`read_document`, `ReadDocument::is_read_only`) and `src/model/diagram.rs` lines 1 to 75 (`Diagram`: `id`, `name`, `description`, `dialect`, `schema.tables`).
8. `crates/dbtablesketch-server/tests/sessions.rs` lines 1 to 80 (a router test on `test_database` with a signed-in user).

## Known facts

1. Checked 2026-12-16 on `52de74f`: `AppError` has no diagram codes yet; `IntoResponse` writes `{"error":{"code","message"}}` and extra fields only for `invalid_fields`. Handlers take `Result<Json<...>, JsonRejection>` and map the rejection to `AppError::InvalidJson`.
2. `dbtablesketch-core` is not a server dependency yet. Add it as a path dependency with `default-features = false` (D4; no sqlparser); `crate-licenses.ts` and `exact-crate-pins.ts` must still pass (a path crate of this workspace needs no version pin; check how `dbtablesketch-wasm` names it).
3. Bodies (D7 below): `POST /api/diagrams` and `PUT /api/diagrams/{diagram_id}?base_revision=<n>` take the document itself as the body (`application/json`), so the stored text is the bytes received. Read the body as `Bytes` (`Result<Bytes, BytesRejection>`), never as `Json`, so nothing is re-serialized. `GET` answers `{"revision": n, "updated_at": "...", "document": <the stored text>}` with the document as `serde_json::value::RawValue` (serde_json's `raw_value` feature), so its bytes inside the answer are exactly the stored ones.
4. axum's default body limit is 2 MB. A 2,000-table document is larger: measure the size of the performance suite's 2,000-table diagram (or a generated one of the same shape) and set `DefaultBodyLimit::max` on the diagram routes with room to spare (32 MiB unless the measure says otherwise), recorded as a decision. Above it: 413 with the code `body_too_large` (map `BytesRejection`'s length limit error; a plain-text 413 would break SV-01.2's JSON errors).
5. CodeQL (`rust/cleartext-logging`) flags names such as `owner_user_id` reaching a format string or assert message, in tests too (part 1's `52de74f`). Keep user ids and session tokens out of messages; label cases with fixed text.
6. Order of checks: `CurrentUser` first (401 `unauthenticated`), then the body (422), then the repository (404, 409). Another user's diagram answers exactly as a missing one (404 `not_found`, same message).

## Code

Files: `crates/dbtablesketch-server/Cargo.toml` (`dbtablesketch-core`, serde_json's `raw_value`), `Cargo.lock`, `src/error.rs`, new `src/features/diagrams/{routes.rs, handlers.rs, service.rs, dto.rs}`, `src/features/diagrams/mod.rs`, `src/routes.rs`, new `tests/diagram_api.rs`, `scripts/ci/server-tests-on-both-databases.ts` (`diagram_api` in `databaseTestFiles`), this plan's README.

1. `AppError` variants, each with its code, status and message in the existing `match` arms: `DiagramExists` (409 `diagram_exists`, "A diagram with this id already exists."), `RevisionConflict { stored_revision: i64 }` (409 `revision_conflict`, "This diagram was changed since you opened it.", and `"revision": <stored_revision>` in the error object, written like `fields`), `InvalidDocument` (422 `invalid_document`, "The body is not a DBTableSketch diagram document."; never the core's details, which can quote the body), `FormatTooNew` (422 `format_too_new`, "This diagram was saved by a newer version of DBTableSketch."), `BodyTooLarge` (413 `body_too_large`). A diagram 404 is `AppError::NotFound { message: "No diagram has this id." }`.
2. `service.rs`, `DiagramService { diagrams: Arc<dyn DiagramRepository>, clock: Arc<dyn Clock> }` with `FromRef<AppState>`:

   ```rust
   /// Reads a document with the core (D4): the list fields, or why it cannot be stored.
   fn read_diagram_document(document: &[u8]) -> Result<(String /* the document's id */, DiagramListFields), AppError> {
       let read = read_document(document).map_err(|_| AppError::InvalidDocument)?;
       if read.is_read_only { return Err(AppError::FormatTooNew); }
       // dialect as its wire name ("mysql"), table_count = schema.tables.len()
   }
   pub async fn create(&self, owner: &User, document: Bytes) -> Result<CreatedDiagram, AppError>  // id from the document; CreateOutcome::AlreadyExists -> DiagramExists
   pub async fn find(&self, owner: &User, diagram_id: &str) -> Result<StoredDiagram, AppError>
   pub async fn save(&self, owner: &User, diagram_id: &str, base_revision: i64, document: Bytes) -> Result<SavedDiagram, AppError>  // a document whose id is not diagram_id: InvalidDocument (D7)
   pub async fn delete(&self, owner: &User, diagram_id: &str) -> Result<(), AppError>
   ```

   The stored text is `String::from_utf8(document.to_vec())` (the core already checked it is UTF-8). Times from the clock.
3. `dto.rs`: `CreatedDiagramBody { id, revision, updated_at }`, `SavedDiagramBody { revision, updated_at }`, `DiagramBody { revision, updated_at, document: Box<RawValue> }`, `SaveQuery { base_revision: i64 }` (a missing or non-integer `base_revision` answers 422 `invalid_fields` with the field `base_revision` and the code `base_revision_required`; take the query as `Result<Query<SaveQuery>, QueryRejection>`). `updated_at` as RFC 3339 text.
4. `routes.rs`: `/diagrams` `post(create_diagram)`; `/diagrams/{diagram_id}` `get(read_diagram).put(save_diagram).delete(delete_diagram)`; the body limit layer on these routes. Merge into `api_routes` after `auth_routes()`. Handlers thin: 201, 200, 200, 204.
5. `tests/diagram_api.rs` on `test_database`, with a signed-in user (the cookie as `sessions.rs` gets it) and a second user for the 404s. The online shop document: `include_str!` of `apps/web/tests/design-parity/fixtures/online-shop.dbts.json` (relative to the test file) or a copy in `tests/fixtures/`, recorded. Tests named by criterion (`// AC: SV-06.1` above each): 201 with revision 1 and 409 `diagram_exists` that keeps the first (SV-06.1); GET gives the saved bytes exactly, compared with the `RawValue`'s text (SV-06.2); PUT with the stored revision gives 200, revision 2 and a later `updated_at` (SV-06.3); PUT with an old revision gives 409 with `revision` and keeps the document, and two PUTs at once with the same base revision give one 200 and one 409 (SV-06.4); DELETE gives 204, then GET, PUT and DELETE give 404 `not_found` (SV-06.5); not JSON, `format` not `dbtablesketch`, no `schema` give 422 `invalid_document`, a `format_version` above the core's give 422 `format_too_new`, and none is stored (SV-06.7); another user's id gives the same 404 body as a missing id to GET, PUT and DELETE (SV-06.6's last clause; part 3 adds the list half); signed out gives 401; a body above the limit gives 413 `body_too_large`.

## Steps

1. `git pull` on `feat/server-storage`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked` (once on SQLite and once with `DBTABLESKETCH_TEST_DATABASE_URL` at the laptop's PostgreSQL 17, never printing its password), `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-06.1 to SV-06.5 and SV-06.7 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
