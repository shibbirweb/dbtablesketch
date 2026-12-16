# Part 1: the diagrams table and its repository on both databases

## Goal

A `diagrams` table in both migration folders and a `DiagramRepository` port with a SQLite and a PostgreSQL adapter: create, find, save with a base revision in one statement, delete and list, each scoped to the owner. Repository tests run on both databases through `test_database`. No endpoint yet.

## Read first

1. This plan's README (Rules, Decisions D2, D3, D5).
2. `crates/dbtablesketch-server/src/features/accounts/repository.rs` (the port pattern) and `src/features/auth/repository.rs` (`SessionRepository`).
3. `crates/dbtablesketch-server/src/infrastructure/db/mod.rs` (`AppDatabase`, the `From` impls, `stored_time`, `read_time`), `sqlite.rs` (the writer and readers, `create_first_user` as the pattern for a write), `postgres.rs` (the same in `$n` placeholders).
4. `crates/dbtablesketch-server/src/state.rs` (`AppState` and `with_database`).
5. `crates/dbtablesketch-server/migrations/sqlite/0003_sessions.sql` and its PostgreSQL twin.
6. `crates/dbtablesketch-server/tests/common/test_database.rs` lines 1 to 130 and one test that uses it, `tests/sessions.rs` lines 1 to 80; `scripts/ci/server-tests-on-both-databases.ts` lines 25 to 50 (`databaseTestFiles`).

## Known facts

1. Checked 2026-12-16 on `9ea0e53`: the migrations are `0001_users`, `0002_user_names`, `0003_sessions` in both folders; the new one is `0004_diagrams.sql` in both. `migrations.rs`'s SV-07.4 test checks the two folders list the same versions and names.
2. `AppDatabase { health, setup, users, sessions }` holds `Arc<dyn ...>` ports built from one `Arc` of the adapter in `From<SqliteDatabase>` and `From<PostgresDatabase>`; `AppState::with_database` copies them into `AppState`. A new port is one more field in both.
3. SQLite writes go through the one writer connection (`self.writer`), reads through `self.readers`; PostgreSQL has one pool. Times are stored as RFC 3339 text with `stored_time` and read with `read_time`.
4. D5: `update` is one `UPDATE diagrams SET document = ?, name = ?, description = ?, dialect = ?, table_count = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND owner_user_id = ? AND revision = ?`. When it changes no row, one read by id and owner tells `NotFound` from `RevisionConflict { stored_revision }`. `RETURNING revision` works on SQLite 3.35 and later (sqlx bundles a newer one) and on PostgreSQL; or compute `base_revision + 1`.
5. D2: `create` inserts with `revision` 1; a primary key clash on `id` (whatever the owner) is `CreateOutcome::AlreadyExists`, never an error: use `INSERT ... ON CONFLICT (id) DO NOTHING` on both and check rows affected.
6. A diagram belongs to one user; `find`, `update`, `delete` take `owner_user_id` and treat another user's diagram as missing.

## Code

Files: new `crates/dbtablesketch-server/src/features/diagrams/{mod.rs, repository.rs}`, `src/features/mod.rs`, `src/infrastructure/db/{mod.rs, sqlite.rs, postgres.rs}`, `src/state.rs`, `migrations/sqlite/0004_diagrams.sql`, `migrations/postgres/0004_diagrams.sql`, new `tests/diagram_repository.rs`, `scripts/ci/server-tests-on-both-databases.ts` (add `diagram_repository` to `databaseTestFiles`), this plan's README.

1. Migration `0004_diagrams.sql`, the same in both folders but for types (`INTEGER` in both is fine; `TEXT` documents in both, D6):

   ```sql
   -- Diagrams (SV-06, D6): the document as text exactly as the editor sent it, and the fields the
   -- list shows, copied from it at each save. Deleting a user deletes their diagrams.
   CREATE TABLE diagrams (
       id TEXT PRIMARY KEY NOT NULL,
       owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
       revision INTEGER NOT NULL,
       document TEXT NOT NULL,
       name TEXT NOT NULL,
       description TEXT NOT NULL,
       dialect TEXT NOT NULL,
       table_count INTEGER NOT NULL,
       created_at TEXT NOT NULL,
       updated_at TEXT NOT NULL
   );

   -- The list reads one user's diagrams, newest first (SV-06.6).
   CREATE INDEX diagrams_owner_updated_at ON diagrams (owner_user_id, updated_at);
   ```

   PostgreSQL: `revision BIGINT`, `table_count BIGINT` (sqlx decodes `i64`), the rest the same.
2. `features/diagrams/repository.rs`:

   ```rust
   /// The fields the list shows, read from the document at each save.
   pub struct DiagramListFields { pub name: String, pub description: String, pub dialect: String, pub table_count: i64 }
   pub struct NewDiagram { pub id: String, pub owner_user_id: String, pub document: String, pub list_fields: DiagramListFields, pub created_at: OffsetDateTime }
   pub struct DiagramChange { pub document: String, pub list_fields: DiagramListFields, pub updated_at: OffsetDateTime }
   pub struct StoredDiagram { pub id: String, pub revision: i64, pub document: String, pub updated_at: OffsetDateTime }
   pub struct DiagramListEntry { pub id: String, pub revision: i64, pub list_fields: DiagramListFields, pub created_at: OffsetDateTime, pub updated_at: OffsetDateTime }
   pub enum CreateOutcome { Created { revision: i64, updated_at: OffsetDateTime }, AlreadyExists }
   pub enum SaveOutcome { Saved { revision: i64, updated_at: OffsetDateTime }, RevisionConflict { stored_revision: i64 }, NotFound }

   #[async_trait]
   pub trait DiagramRepository: Send + Sync {
       async fn create(&self, new_diagram: NewDiagram) -> Result<CreateOutcome, AppError>;
       async fn find(&self, owner_user_id: &str, diagram_id: &str) -> Result<Option<StoredDiagram>, AppError>;
       async fn save(&self, owner_user_id: &str, diagram_id: &str, base_revision: i64, change: DiagramChange) -> Result<SaveOutcome, AppError>;
       async fn delete(&self, owner_user_id: &str, diagram_id: &str) -> Result<bool, AppError>;
       /// The owner's diagrams, newest `updated_at` first, without documents.
       async fn list(&self, owner_user_id: &str) -> Result<Vec<DiagramListEntry>, AppError>;
   }
   ```

   Derive `Clone, Debug, PartialEq, Eq` where the tests compare values. Doc comments in the style of `accounts/repository.rs`.
3. `impl DiagramRepository for SqliteDatabase` and `for PostgresDatabase` (facts 3 to 6); `AppDatabase.diagrams` and `AppState.diagrams` (`Arc<dyn DiagramRepository>`).
4. `tests/diagram_repository.rs`, each test on `test_database(...)` with a user created first (as `sessions.rs` does): create then find gives revision 1 and the same document text byte for byte (a document with non-ASCII text and a long string); create with an existing id gives `AlreadyExists` and keeps the first; save with the stored revision gives revision 2 and the new document; save with an old revision gives `RevisionConflict { stored_revision }` and changes nothing; two saves started together with the same base revision (`tokio::join!`) give one `Saved` and one `RevisionConflict`; save, find and delete of another user's diagram give `NotFound`, `None`, `false`; delete then find gives `None`; list gives only the owner's diagrams, newest `updated_at` first (times from a fixed clock a second apart); deleting the user deletes their diagrams. No criterion IDs yet: these back SV-06.1 to SV-06.6, whose API tests come in parts 2 and 3.

## Steps

1. `git pull` on `feat/server-storage`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked` (once on SQLite and once with `DBTABLESKETCH_TEST_DATABASE_URL` at the laptop's PostgreSQL 17, never printing its password), `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the repository tests pass on SQLite and on PostgreSQL in CI (`rust` and `server tests (PostgreSQL 15)`) and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
