# Part 1: the account deletion in one transaction

## Goal

`UserRepository::delete_account` in both database adapters deletes the user's sessions, diagrams and the user in one transaction (D1), and nothing at all when any statement fails (AC-02.3); afterwards the user, their diagrams, sessions and favorites are gone (AC-02.4 database half).

## Read first

1. This plan's README (Rules, Decisions D1 and D2).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-02.
3. `crates/dbtablesketch-server/src/features/accounts/repository.rs` (the `UserRepository` port).
4. `crates/dbtablesketch-server/src/infrastructure/db/sqlite.rs` and `postgres.rs` (`impl UserRepository`, and how a transaction is used elsewhere in them, for example creating the first user or the diagram writes).
5. `crates/dbtablesketch-server/migrations/sqlite/` `0003_sessions.sql` to `0006_diagram_thumbnails.sql` (the tables and their `ON DELETE CASCADE`).
6. `crates/dbtablesketch-server/tests/common/test_database.rs` (`test_database`, `execute`, `count`, `kind`) and `tests/account.rs` (how an account test builds its users and diagrams), `scripts/ci/server-tests-on-both-databases.ts`.

## Known facts

1. Checked 2026-12-17: `sessions.user_id`, `diagrams.owner_user_id`, `diagram_favorites.user_id` reference `users(id)` and `diagram_favorites.diagram_id`, `diagram_thumbnails.diagram_id` reference `diagrams(id)`, all `ON DELETE CASCADE`, on both databases; SQLite opens with `foreign_keys(true)`.
2. `TestDatabase::execute(sql, values)` runs a statement on the test's own database and `kind()` tells SQLite from PostgreSQL, so the test can add the trigger of D2 in each dialect.

## Code

Files: `src/features/accounts/repository.rs`, `src/infrastructure/db/{sqlite.rs, postgres.rs}`, new `tests/account_deletion.rs`, `scripts/ci/server-tests-on-both-databases.ts`, this README.

1. `repository.rs`: on `UserRepository`,
   ```
   /// Deletes the user's sessions, their diagrams (with their favorites and thumbnails) and the
   /// user in one transaction (AC-02.2, AC-02.3, D1): all or nothing. `false` when no user has
   /// this id.
   async fn delete_account(&self, user_id: &str) -> Result<bool, AppError>;
   ```
   Every fake `UserRepository` in `tests/common/mod.rs` (and any in `src`) gains it (an unreachable or simple answer, as their other methods do).
2. Both adapters: `let mut transaction = self.pool.begin().await?;` then, on `&mut *transaction`, `DELETE FROM sessions WHERE user_id = ?`, `DELETE FROM diagrams WHERE owner_user_id = ?`, `DELETE FROM users WHERE id = ?` (`$1` on PostgreSQL); `rows_affected() == 0` on the last means no such user: roll back (drop) and answer `false`; else `commit` and answer `true`. Errors map as the file's other methods map them; a dropped transaction rolls back.
3. `tests/account_deletion.rs` (add `"account_deletion"` to `databaseTestFiles`), each test on its own `test_database("<test name>")`:
   - `// AC: AC-02.4` `delete_account_removes_the_user_their_diagrams_sessions_and_favorites`: two users, each with two diagrams, a session each, a thumbnail on one of the first user's diagrams, and favorites both ways (the first user starring the second's diagram and the reverse); `delete_account(first)` answers `true`; counts: no user row, sessions, diagrams, thumbnails or favorites of the first user, and no favorite on the first user's diagrams; the second user, their diagrams and their session are all still there.
   - `// AC: AC-02.3` `a_failure_after_the_diagrams_are_deleted_keeps_everything`: the same data; add the D2 trigger (SQLite: `CREATE TRIGGER refuse_user_delete BEFORE DELETE ON users BEGIN SELECT RAISE(ABORT, 'refused by the test'); END`; PostgreSQL: `CREATE FUNCTION refuse_user_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$` and `CREATE TRIGGER refuse_user_delete BEFORE DELETE ON users FOR EACH ROW EXECUTE FUNCTION refuse_user_delete()`); `delete_account(first)` answers an error; the user, every diagram, session, thumbnail and favorite count is what it was before.
   - `// AC: AC-02.4` `deleting_an_unknown_user_answers_false_and_deletes_nothing`.
   Create the rows through the repositories where a method exists (the way `tests/account.rs` and `tests/diagram_repository.rs` do), raw `execute` only for what has none.

## Steps

1. `git pull` on `feat/delete-account`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked` (and `bun test scripts/ci/server-tests-on-both-databases.test.ts` if it lists the files), then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the PostgreSQL server tests included) and fix what this part broke.

## Done when

- When the AC-02.3 and AC-02.4 repository tests pass in CI on SQLite and PostgreSQL and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
