# Part 1: the instance settings and their API

## Goal

The instance settings `sign_up_open` and `update_check` (D2) stored in the app database on both databases, read with their defaults, and `GET` and `PUT /api/instance/settings` for the instance admin only: 403 `forbidden` for a member, 401 signed out, 422 with field errors for an unknown key or a bad value, and a saved value kept across a restart.

## Read first

1. This plan's README (Rules, Decisions D2).
2. `docs/plans/acceptance/07-platform.md`, SV-05.2 to SV-05.5.
3. `crates/dbtablesketch-server/src/features/accounts/repository.rs` (the port pattern, `ADMIN_ROLE`, `User`) and `src/features/auth/current_user.rs` lines 1 to 50 (`CurrentUser`).
4. `crates/dbtablesketch-server/src/error.rs` lines 36 to 100 (`FieldError`, `AppError`) and the `match` arms below them.
5. `crates/dbtablesketch-server/src/infrastructure/db/mod.rs` (`AppDatabase`, the `From` impls, `stored_time`), the `DiagramRepository` impls in `sqlite.rs` and `postgres.rs` (a recent port on both databases, as a pattern).
6. `crates/dbtablesketch-server/src/features/diagrams/{routes.rs, handlers.rs}` (a recent feature's routes and thin handlers) and `src/routes.rs` lines 40 to 65 (`api_routes`).
7. `crates/dbtablesketch-server/tests/diagram_list.rs` lines 1 to 80 (a router test on `test_database` with a signed-in user, `reopen()`), and `tests/common/test_database.rs`'s `execute` (to add a member row directly).

## Known facts

1. Checked 2026-12-16 on `189cf46`: migrations `0001` to `0006` in both folders; the new one is `0007_instance_settings.sql`. `users.role` is `admin` (the instance admin, SV-03.3) or `member`; no endpoint creates a member yet (part 2's sign-up does), so the tests insert one with `TestDatabase::execute` and sign it in as `sessions.rs` does, or through a `NewSession` on the repository.
2. `FieldError { field: &'static str, code: &'static str, message: &'static str }`: an unknown key's name is not static. Either answer unknown keys under one fixed field (for example `settings` with the code `unknown_setting` and the key in the message), or change `FieldError` to hold owned text, keeping every existing answer the same; record the choice.
3. D2: one row per key, the value as JSON text; a key with no row reads its default. A `PUT` takes a JSON object with any subset of the known keys and saves them in one transaction, or saves nothing when any key or value is refused (every refused key reported at once, as `invalid_fields` does). It answers 200 with every setting after the save, as `GET` does.
4. The registry: a list of setting definitions (key, how to check a JSON value, the default), so `update_check`'s allowed values (`off`, `manual`, `daily`) and `sign_up_open`'s type live in one place; `GET` lists them in a fixed order.
5. The admin check: `CurrentUser` and then the role; a member gets 403 with the new code `forbidden` ("Only the instance admin can do this."). Signed out: 401 `unauthenticated` from `CurrentUser`, as every API.
6. CodeQL flags user ids and passwords in log lines and assert messages, in tests too; label test cases with fixed text.

## Code

Files: `migrations/sqlite/0007_instance_settings.sql`, `migrations/postgres/0007_instance_settings.sql`, `src/error.rs` (`Forbidden`, the unknown key's field error per fact 2), new `src/features/instance/{mod.rs, settings.rs, repository.rs, service.rs, handlers.rs, dto.rs, routes.rs}`, `src/features/mod.rs`, `src/infrastructure/db/{mod.rs, sqlite.rs, postgres.rs}`, `src/state.rs`, `src/routes.rs`, `tests/common/mod.rs` (a fake for the new port if `fixture_state_with` needs one), new `tests/instance_settings.rs`, `scripts/ci/server-tests-on-both-databases.ts` (`instance_settings` in `databaseTestFiles`), this plan's README.

1. Migration: `CREATE TABLE instance_settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL, updated_at TEXT NOT NULL);` in both folders, with a comment naming SV-05 and D2.
2. `features/instance/settings.rs`: the registry (fact 4), for example `pub struct SettingDefinition { pub key: &'static str, pub default: fn() -> serde_json::Value, pub check: fn(&serde_json::Value) -> Result<(), FieldError> }` and `pub const INSTANCE_SETTINGS: &[SettingDefinition]` with `sign_up_open` and `update_check`; `pub struct InstanceSettings { pub sign_up_open: bool, pub update_check: UpdateCheckMode }` read from the stored values for other features (part 2's sign-up reads `sign_up_open`).
3. `repository.rs`: `#[async_trait] pub trait InstanceSettingsRepository: Send + Sync { async fn read_all(&self) -> Result<Vec<(String, String)>, AppError>; async fn save(&self, values: Vec<(String, String)>, updated_at: OffsetDateTime) -> Result<(), AppError>; }` (`save` upserts every pair in one transaction with `INSERT ... ON CONFLICT (key) DO UPDATE`); both adapters; `AppDatabase.instance_settings` and `AppState.instance_settings`.
4. `service.rs` (`InstanceSettingsService` with `FromRef<AppState>`: the repository, the clock): `read(&self) -> InstanceSettings`, `settings_body(&self) -> serde_json::Map` (every key with its stored or default value), `save(&self, admin: &User, changes: serde_json::Map) -> Result<Map, AppError>` (fact 3, 5). Handlers `read_instance_settings` and `save_instance_settings`; routes `/instance/settings` `get(...).put(...)` merged into `api_routes`; a body that is not a JSON object is 400 `invalid_json` as elsewhere.
5. `tests/instance_settings.rs` (`// AC:` above each): SV-05.2 (a member gets 403 `forbidden` to `GET` and `PUT` and nothing changes; signed out 401); SV-05.3 (an unknown key, `sign_up_open: "yes"`, `update_check: "hourly"` each give 422 with the field errors, and a body mixing a good and a bad value saves nothing); SV-05.4 (a saved value, `TestDatabase::reopen()`, a new `AppState`, the same answer); SV-05.5 (a new instance answers `sign_up_open: false` and `update_check: "off"`, the admin turns `sign_up_open` on and `GET` answers `true`).

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun test scripts/ci`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server tests (PostgreSQL 15)` job runs the database tests on PostgreSQL) and fix what this part broke.

## Done when

- When the SV-05.2 to SV-05.5 tests pass in CI on both databases and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
