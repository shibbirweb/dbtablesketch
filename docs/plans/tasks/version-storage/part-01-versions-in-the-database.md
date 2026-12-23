# Part 1: Versions in the database

## Goal

Versions can be tagged, listed, read and deleted through a repository port, the same on SQLite and PostgreSQL.

## Read first

1. This plan's README.
2. D23 in `docs/plans/04-decisions.md`, VH-01 to VH-03 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `diagrams` has `id`, `owner_user_id`, `revision`, `document` (text as the editor sent it). Its rows go with the user; favorites and thumbnails go with the diagram by `ON DELETE CASCADE`, and SQLite is opened with `foreign_keys(true)`.
- Migrations end at `0007_instance_settings.sql` in both folders; `tests/migrations.rs` checks that they are the same.
- `tests/diagram_repository.rs` runs one set of tests on both databases through `tests/common/test_database.rs`; PostgreSQL runs in CI's `server tests` jobs.
- Every method takes the owner, and another user's diagram answers as a missing one.

## Code

Files, all in `crates/dbtablesketch-server/`: new `migrations/{sqlite,postgres}/0008_diagram_versions.sql`; new `src/features/versions/` with `mod.rs` and `repository.rs`; `src/infrastructure/db/sqlite.rs`, `postgres.rs` and `mod.rs`; `src/state.rs`; new `tests/version_repository.rs`; the list of migrations wherever a test counts them.

1. **Table** `diagram_versions`: `id` (text, primary key), `diagram_id` (references `diagrams`, `ON DELETE CASCADE`), `author_user_id` (null allowed, references `users`, `ON DELETE SET NULL`), `name`, `note` (empty text for none), `revision`, `document`, `created_at`; types as `0004_diagrams.sql` of the same database. An index on `(diagram_id, created_at)`. A comment at the top as the other migrations have.
2. **Port** `VersionRepository`:
   ```rust
   async fn tag(&self, owner_user_id: &str, new_version: NewVersion) -> Result<TagOutcome, AppError>;
   async fn list(&self, owner_user_id: &str, diagram_id: &str) -> Result<Option<Vec<VersionListEntry>>, AppError>;
   async fn find_document(&self, owner_user_id: &str, diagram_id: &str, version_id: &str) -> Result<Option<String>, AppError>;
   async fn delete(&self, owner_user_id: &str, diagram_id: &str, version_id: &str) -> Result<bool, AppError>;
   ```
   `NewVersion`: id, diagram id, revision, name, note, created at. `TagOutcome`: `Tagged`, `RevisionConflict { stored_revision }`, `NotFound`, as `SaveOutcome`. `VersionListEntry`: id, name, note, revision, created at, author's name or none. `list` answers `None` for a diagram the owner does not have and never reads `document`.
3. **Tagging is one statement**, `INSERT ... SELECT` from `diagrams` where id, owner and revision match, so the copy is of exactly that revision; only when it inserted nothing, a second query tells a conflict from a missing diagram, as `save` does.
4. **Order:** newest `created_at` first, then the higher id (UUIDv7) for the same moment.
5. **Tests**, on both databases: the document comes back byte for byte (a document with `\\u` escapes, spaces and non-ASCII text); VH-01.5: 20 versions and 50 saves, all 20 as they were tagged; a revision that is not the stored one, older and newer; another user's diagram for each method; a version id of another diagram; deleting one version keeps the others; deleting the diagram or the account deletes them; two versions of one name are allowed.

## Steps

1. `git pull` on `feat/version-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The tests of point 5 pass on SQLite here and on PostgreSQL in CI.
- A database of `develop` migrates and keeps its diagrams (a test).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; diagrams save, list and delete as before.
- Tick this part in README Status and rewrite README Handoff.
