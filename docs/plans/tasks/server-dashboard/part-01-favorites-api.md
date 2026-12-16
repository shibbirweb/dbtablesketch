# Part 1: the favorites API

## Goal

`PUT /api/diagrams/{diagram_id}/favorite` and `DELETE` the same path answer 204 and can be sent twice with the same result; the list's `is_favorite` follows them for that user only; another user's diagram id answers 404 `not_found`; a favorite stays after a rename and goes with the diagram (SV-06.5) and with the user (AC-02) (DM-10.1, DM-10.4).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, the criteria this part covers.
3. `crates/dbtablesketch-server/src/features/diagrams/{routes.rs, handlers.rs, service.rs, repository.rs}` (the routes, `DiagramService` and the `DiagramRepository` port: `delete`, `list`, the thumbnail methods as the pattern for a per-diagram method that checks the owner), `src/infrastructure/db/{sqlite.rs, postgres.rs}` (`impl DiagramRepository`, the list query that reads `is_favorite`), `migrations/sqlite/0005_diagram_favorites.sql` and its PostgreSQL twin.
4. `crates/dbtablesketch-server/tests/diagram_list.rs` (`TestServer`, `add_favorite` writes the row directly today, `list`), `tests/diagram_api.rs` (renaming through `PUT`, deleting), `tests/account_deletion.rs` (a user's favorites go with the account, AC-02).

## Known facts

1. Checked 2026-12-17: `diagram_favorites (diagram_id, user_id, created_at)` exists in both migration folders with `PRIMARY KEY (diagram_id, user_id)` and `ON DELETE CASCADE` to `diagrams` and `users`; the list already answers `is_favorite` for the signed-in user (SV-06.12). No route writes a favorite yet: the list test inserts rows by hand.
2. In Phase 1b a user sees only their own diagrams, so a favorite is only ever on one of the user's own diagrams; another user's diagram id answers 404 `not_found`, as every other diagram route does (SV-06).

## Code

Files: `src/features/diagrams/{routes.rs, handlers.rs, service.rs, repository.rs}`, `src/infrastructure/db/{sqlite.rs, postgres.rs}`, the fake `DiagramRepository` in `tests/common/mod.rs` if one exists, new `tests/diagram_favorites.rs`, `scripts/ci/server-tests-on-both-databases.ts`, this README.

1. `repository.rs`, on `DiagramRepository`:
   ```
   /// Marks or unmarks the diagram as one of the owner's favorites (DM-10.1): `false` when the
   /// owner has no diagram with this id. Marking twice or unmarking an unmarked one changes nothing.
   async fn set_favorite(&self, owner_user_id: &str, diagram_id: &str, is_favorite: bool, now: OffsetDateTime) -> Result<bool, AppError>;
   ```
   Both adapters: check the diagram exists for that owner (`SELECT 1 FROM diagrams WHERE id = ? AND owner_user_id = ?`), then `INSERT ... ON CONFLICT (diagram_id, user_id) DO NOTHING` (both databases support it) or `DELETE FROM diagram_favorites WHERE diagram_id = ? AND user_id = ?`; one transaction is enough, no race matters beyond the primary key.
2. `service.rs`: `set_favorite(&self, owner: &User, diagram_id: &str, is_favorite: bool) -> Result<(), AppError>`, `false` answering `AppError::NotFound` with the same message the other diagram routes use, the time from the `Clock`.
3. `handlers.rs` and `routes.rs`: `PUT` and `DELETE /diagrams/{diagram_id}/favorite`, no body, `CurrentUser` required (401 without a session), 204 on success. Update the routes' doc comment.
4. `tests/diagram_favorites.rs` (in `databaseTestFiles`), a `TestServer` like `diagram_list.rs`'s:
   - `// AC: DM-10.1` `put_and_delete_favorite_answer_204_and_can_be_sent_twice`: `PUT` twice, list says `is_favorite: true`; `DELETE` twice, list says `false`; every answer 204.
   - `// AC: DM-10.1` `a_favorite_is_the_users_own`: the admin's favorite on their diagram; a member's list never shows the admin's diagram; the member's `PUT` and `DELETE` on the admin's diagram id answer 404 `not_found` and leave the admin's favorite; an unknown id 404; no session 401.
   - `// AC: DM-10.4` `a_favorite_stays_after_a_rename`: favorite, then save the document with a new name through `PUT /api/diagrams/{id}`; the list still says `is_favorite: true` with the new name.
   - `// AC: DM-10.4` `deleting_the_diagram_or_the_user_removes_the_favorite_rows`: count `diagram_favorites` rows after `DELETE /api/diagrams/{id}` (none for that diagram) and after the member deletes their account through `DELETE /api/account` (none for that user).
   - Change `diagram_list.rs`'s `add_favorite` to call the new route if that keeps it simple; otherwise leave it.

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-10.1 and DM-10.4 Rust tests pass in CI on SQLite and PostgreSQL and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
