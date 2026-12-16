# Part 3: the diagram list, a restart, and 50 saves at once on SQLite

## Goal

`GET /api/diagrams` with `id`, `name`, `description`, `dialect`, `revision`, `table_count`, `created_at`, `updated_at`, `thumbnail_revision` (null until part 4) and `is_favorite` (from a new, empty `diagram_favorites` table, D3), never the documents; the Rust half of SV-06.8 (a new `AppState` on the same SQLite file gives the same bytes); SV-07.6 (50 saves of different diagrams at the same time on SQLite all answer 200).

## Read first

1. This plan's README (Rules, Decisions D1, D3, D6, D7, D10, Handoff: part 2's API).
2. `docs/plans/acceptance/07-platform.md`, SV-06.6, SV-06.8 (the Rust half), SV-06.12 and SV-07.6.
3. `crates/dbtablesketch-server/src/features/diagrams/{repository.rs, routes.rs, handlers.rs, dto.rs}` and `service.rs` lines 60 to 160.
4. `crates/dbtablesketch-server/src/infrastructure/db/{sqlite.rs, postgres.rs}`: the `list` of each `DiagramRepository` impl, and `mod.rs`'s `sort_newest_first` (D6).
5. `crates/dbtablesketch-server/migrations/sqlite/0004_diagrams.sql` and its PostgreSQL twin.
6. `crates/dbtablesketch-server/tests/diagram_api.rs` lines 1 to 120 (the signed-in requests and the fixture) and `tests/common/test_database.rs` lines 380 to 400 (`reopen`).

## Known facts

1. Checked 2026-12-16 on `850a5bb`: `DiagramRepository::list(owner_user_id)` returns `DiagramListEntry { id, revision, list_fields { name, description, dialect, table_count }, created_at, updated_at }`, newest first (D6). No route answers `GET /api/diagrams` yet.
2. The online shop fixture has 17 tables and a description; SV-06.12's test needs a document with 7 tables and a description. Make one: a small fixture in `crates/dbtablesketch-server/tests/fixtures/` (seven tables, a relationship or two, a description), checked by the core's reader in the test, or the online shop cut to its first seven tables with what refers to the others removed. Record which.
3. D3: favorites live in `diagram_favorites`, added now as migration `0005_diagram_favorites.sql` in both folders (`diagram_id` references `diagrams(id) ON DELETE CASCADE`, `user_id` references `users(id) ON DELETE CASCADE`, `created_at`, primary key `(diagram_id, user_id)`). Nothing writes it until DM-10; the list reads it, so `is_favorite` is `false` for now, and a test that inserts a row through `TestDatabase::execute` sees `true` for that user only.
4. `thumbnail_revision` is always present in the list and `null` until part 4 adds `diagram_thumbnails`.
5. D10: SV-07.6's test goes through `test_database` like every other: it proves SQLite's busy timeout and one writer in the SQLite run (the criterion), and runs on PostgreSQL too. It needs a multi-thread runtime (`#[tokio::test(flavor = "multi_thread", worker_threads = 8)]`) and opens its database before spawning, so the test database record names the test (part 4 of `server-postgres`: the thread name).
6. The SV-06.8 Rust half: save through the router, `TestDatabase::reopen()` (new connections on the same file or database), a new `AppState` from it (`database.state()`), then `GET` gives the same bytes.

## Code

Files: `migrations/sqlite/0005_diagram_favorites.sql`, `migrations/postgres/0005_diagram_favorites.sql`, `src/features/diagrams/{repository.rs, service.rs, handlers.rs, dto.rs, routes.rs}`, `src/infrastructure/db/{sqlite.rs, postgres.rs}`, `tests/diagram_repository.rs` (the new field), new `tests/diagram_list.rs`, maybe `tests/fixtures/<seven-table fixture>`, `scripts/ci/server-tests-on-both-databases.ts` (`diagram_list` in `databaseTestFiles`), this plan's README.

1. `DiagramListEntry` gains `is_favorite: bool` (for the owner asking) and `thumbnail_revision: Option<i64>` (always `None` in this part). Both adapters' `list` read `is_favorite` with `EXISTS (SELECT 1 FROM diagram_favorites WHERE diagram_id = diagrams.id AND user_id = ?)`; never select `document`.
2. `DiagramService::list(&self, owner: &User) -> Result<Vec<DiagramListEntry>, AppError>`; handler `list_diagrams` answering 200 with a JSON array of `DiagramListItemBody { id, name, description, dialect, revision, table_count, created_at, updated_at, thumbnail_revision, is_favorite }` (`wire_time` for the times); route `/diagrams` becomes `get(list_diagrams).post(create_diagram)`.
3. `tests/diagram_list.rs` (`// AC:` above each):
   - SV-06.6: two users with diagrams each; each list holds only its own, newest `updated_at` first (save one later and see it move first), with `id`, `name`, `dialect`, `revision`, `updated_at` and no `document` key.
   - SV-06.12: the seven-table fixture saved; its list item has `description`, `table_count` 7, `created_at`, `thumbnail_revision` null and `is_favorite` false; a `diagram_favorites` row for the owner makes it `true` for the owner and leaves the other user's list unchanged; after a `PUT` of a document with a new name and description the list shows the new ones.
   - SV-06.8 (Rust half): fact 6.
   - SV-07.6: 50 diagrams created, then 50 `PUT`s of different diagrams sent at the same time (each its own `tokio::spawn` of `router.clone().oneshot(...)`), all 200; then each `GET` has revision 2.
   - Deleting a diagram deletes its favorite rows (`count` on `diagram_favorites`), a check DM-10.4 will name later.

## Steps

1. `git pull` on `feat/server-storage`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked` (once on SQLite and once with `DBTABLESKETCH_TEST_DATABASE_URL` at the laptop's PostgreSQL 17, never printing its password), `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-06.6, SV-06.12 and SV-07.6 (and the Rust half of SV-06.8) tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
