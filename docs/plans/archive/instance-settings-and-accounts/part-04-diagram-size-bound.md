# Part 4: the diagram size bound

## Goal

The startup setting `DBTABLESKETCH_MAX_DIAGRAM_BYTES` (flag, variable, file key, `--help`, `config.example.toml`; default 64 MiB) bounds the diagram routes' bodies in place of the 32 MiB constant (D4); above it 413 `diagram_too_large`; the editor on the server build shows that message as the save's reason and keeps the unsaved changes.

## Read first

1. This plan's README (Rules, Decision D4, Handoff).
2. `docs/plans/acceptance/07-platform.md`, SV-05.8 and SV-01.7 (every setting has a flag, a variable, a file key, `--help` text and a `config.example.toml` block).
3. `crates/dbtablesketch-server/src/config.rs`: `SettingDefinition`, `DATABASE_CONNECT_SECONDS_SETTING` and every place `database_connect_seconds` appears (the pattern for a whole-number setting: the list of definitions, `Settings`, the command line, the file, `pick_required`, its parser and its error); `config.example.toml` lines 36 to 41.
4. `crates/dbtablesketch-server/src/features/diagrams/{routes.rs, handlers.rs}` (`DIAGRAM_BODY_LIMIT_BYTES`, `body_rejection_error`), `src/routes.rs` (`api_routes`), `src/state.rs`, `src/error.rs` (`BodyTooLarge`).
5. `crates/dbtablesketch-server/tests/diagram_api.rs` (the 413 test) and `tests/settings.rs` (SV-01.7's tests over every definition).
6. `apps/web/src/lib/storage/server-storage.ts` lines 110 to 180 (how an error answer becomes a `StorageError`), `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` (`storageProblemReason`), `apps/web/tests/server/server-fixture.ts` lines 130 to 160 (`serverSettings` passes variables to one test's server) and `diagrams-conflicts.spec.ts` (part 6 of server-storage: a failed save shows "not saved" with the reason).

## Known facts

1. Checked 2026-12-16: `diagram_routes()` takes no arguments and layers `DefaultBodyLimit::max(DIAGRAM_BODY_LIMIT_BYTES)` (32 MiB); the handlers map a too-large body to `AppError::BodyTooLarge` (413 `body_too_large`). The thumbnail route has its own 256 KiB layer and keeps `body_too_large` (D4).
2. The new startup setting `max_diagram_bytes` (`--max-diagram-bytes`, `DBTABLESKETCH_MAX_DIAGRAM_BYTES`, file key `max_diagram_bytes`; a whole number of bytes, 1 or more; default 67108864, 64 MiB; `--help`: "The largest diagram document the server takes, in bytes: a safety bound well above the largest supported diagram, not a feature limit."), placed after `database_connect_seconds` in the definitions and in `config.example.toml`. A bad value stops the binary with SV-01.6's message, as the connect seconds do.
3. `AppState` gains `max_diagram_bytes: usize` (from `Settings`, a builder like `with_public_url`; tests' states use the default); `api_routes(state)` passes it to `diagram_routes(max_diagram_bytes)`. Above it the diagram routes answer 413 with the new code `diagram_too_large` ("This diagram is larger than this server takes."), a new `AppError` variant used only there.
4. The editor: a `PUT` or `POST` answered 413 `diagram_too_large` is a `failed` save with the server's message (server-storage part 5 already turns an API error into `StorageError("failed", message)`), so the status reads "not saved" with that message and the changes stay unsaved; check it, and add only what is missing.
5. A Playwright test sets a small bound for its own server with `test.use({ serverSettings: { DBTABLESKETCH_MAX_DIAGRAM_BYTES: "<a size just above the online shop document>" } })`, opens the online shop from the server (`diagram-steps.ts`), adds tables until a save goes over, and finds "not saved" with the message, the changes kept (a reload asks first, or the edit is still on the canvas), and `GET` still answering the last revision that fit.

## Code

Files: `crates/dbtablesketch-server/{src/config.rs, config.example.toml, src/state.rs, src/routes.rs, src/main.rs (if the state is built there), src/error.rs, src/features/diagrams/{routes.rs, handlers.rs}, tests/diagram_api.rs, tests/settings.rs if a list is named there}`, `apps/web/src/lib/storage/server-storage.ts` and its test (only if fact 4 finds a gap), new `apps/web/tests/server/diagrams-size-bound.spec.ts`, this plan's README.

1. The setting (fact 2) with SV-01.7's tests passing over it unchanged (they read every definition), and a test that a bad value stops the binary or the settings reader.
2. The state and routes (fact 3); `DIAGRAM_BODY_LIMIT_BYTES` removed; server-storage's D8 note in its doc comment updated to point here.
3. `tests/diagram_api.rs`: the 413 test becomes SV-05.8 (`// AC: SV-05.8`): a state with a small `max_diagram_bytes` answers 413 `diagram_too_large` to `POST` and `PUT` one byte over it and stores nothing; a body at the bound is taken; the default is 64 MiB.
4. `diagrams-size-bound.spec.ts` (fact 5), title starting with `SV-05.8`; never run locally.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-05.8 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
