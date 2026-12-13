# rust-server The Rust server (#263, SV-01)

SV-01: the self-hosted server's first crate, `crates/dbtablesketch-server`, one binary that serves the embedded app and the API on one listener. It covers SV-01.1 to SV-01.12 in `docs/plans/acceptance/07-platform.md`: settings from the command line, environment, a TOML file and defaults; the router with stable API errors, security headers and request logs; the embedded app with content types, caching and compression; the app database (SQLite in the data folder) behind `GET /api/health`; the first-run redirect to `/setup`; graceful shutdown. Docker (SV-02), setup and accounts (SV-03, SV-04), diagrams (SV-05 onward) and PostgreSQL (SV-07) are later tasks.

The architecture is settled: `docs/plans/10-architecture.md` (Server patterns; Folder structure, Rust server) and decisions D3, D6, D10 and D17 in `docs/plans/04-decisions.md`: Axum on Tokio, SQLx with migrations at startup from `migrations/sqlite/`, clap with environment variables, a TOML file read with serde, `tracing` with `tracing-subscriber`, rust-embed for the app, ports as `Arc<dyn Trait + Send + Sync>` in `AppState`, one `AppError: IntoResponse`.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-server part N from docs/plans/tasks/rust-server/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/rust-server` (the only feature worktree) | 2026-12-13 |
| Branch | `feat/rust-server` from `origin/develop` at `262425e`; each part pulls it first | 2026-12-13 |
| Commits | `<type>:[#263] summary` | 2026-12-13 |
| Pull request | #720 (draft; part 5 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #263 (SV-01, the feature); part sub-issues #715 to #719 (label `part`) | 2026-12-13 |
| Criteria | SV-01.1 to SV-01.12 (tests name them; the adviser ticks them at the fold) | 2026-12-13 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-server`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 30 runs) before writing that CI is green; PF-01.5, PF-03.1, RL-09.2 and PG-11.2 are known near-flakes, re-run them once (`gh run rerun <run> --failed`). A part that adds or renames a CI job says so in Handoff: the adviser runs `sync-required-checks.ts` once the pull request's checks pass.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` stays pure (CR-03.11, `scripts/ci/core-has-no-io.ts`): the server depends on the core, never the other way.
- Layers as `10-architecture.md` says: handlers parse, call and respond; services hold rules and know no HTTP status or SQL; ports are traits in `repository.rs` (or a named port file); adapters live in `infrastructure/`. Add an abstraction only when a second real use or a test needs it.
- Every server dependency is added with an exact version (`= "x.y.z"`, the newest release when the part adds it; D3: "versions are pinned exactly when the server crate starts"), with only the features it needs, and passes `scripts/ci/crate-licenses.ts`.
- The rust job runs on Linux, macOS and Windows: tests that need Unix signals are `#[cfg(unix)]`, paths are built with `Path::join`, and no test needs a fixed port (bind `127.0.0.1:0`).
- No user-visible change until a later task ships the binary (SV-02's Docker image): no `CHANGELOG.md` line in this plan.
- Rust tests name criteria with `// AC: <ID>` on the line above `#[test]` or `#[tokio::test]` (never inside the function body: `scripts/acceptance.ts` reads the next `fn` line).
- Never run Playwright locally. Rust: fmt, clippy (`--all-targets --locked -- -D warnings`), `cargo test --locked`, then `cargo clean`.
- Never read a file through a path with a glob or `..` outside the worktree.
- Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/rust-server/`.

## Shared result files

- `crates/dbtablesketch-server/config.example.toml`: every setting with its environment variable and default (SV-01.7); each part that adds a setting adds it here.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-crate-and-settings.md` | opus | #715 | The server crate with its pinned dependencies, the settings from flags, environment, TOML and defaults, the stop on a bad setting, `--help` and `config.example.toml` checked against the settings (SV-01.5 to SV-01.7) |
| 2 | `part-02-router-errors-logs.md` | opus | #716 | `build_router`, `AppState`, `AppError` with stable codes, the `/api/` 404, the security headers and one log line per request, text or JSON (SV-01.2 API half, SV-01.10 request lines, SV-01.11, SV-01.12) |
| 3 | `part-03-embedded-app.md` | opus | #717 | The app's build embedded with rust-embed behind an assets port: `index.html` for page paths, 404 for missing `/_app/` files, content types, cache headers, gzip and brotli (SV-01.1 app half, SV-01.2 page half, SV-01.3) |
| 4 | `part-04-database-and-health.md` | opus | #718 | The data folder and its SQLite app database with migrations at startup, `GET /api/health` through a database port, and page paths redirecting to `/setup` while no user exists (SV-01.4, SV-01.8) |
| 5 | `part-05-binary-and-shutdown.md` | opus | #719 | The binary listening on the configured address, its startup log line, graceful shutdown on SIGTERM and Ctrl+C, tests that start the real binary; the pull request ready (SV-01.1 address half, SV-01.9, SV-01.10 startup line) |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 The crate and its settings (SV-01.5 to SV-01.7), 2026-12-13
- [x] Part 2 Router, errors, headers, request logs (SV-01.2, SV-01.10 to SV-01.12), 2026-12-13
- [ ] Part 3 The embedded app (SV-01.1 to SV-01.3)
- [ ] Part 4 App database and health (SV-01.4, SV-01.8)
- [ ] Part 5 The binary and shutdown (SV-01.1, SV-01.9, SV-01.10)

## Decisions

- D1 (2026-12-13, adviser): five parts in the order of `10-architecture.md`'s layers (settings, router, assets, database, binary), so each part's tests run the real router with a test `AppState` (SV-01's note) and only part 5 starts the binary. Each part leaves `cargo test` green on all three operating systems.
- D2 (2026-12-13, adviser): the default data folder is `data` in the working directory (`DBTABLESKETCH_DATA_DIR`, flag `--data-dir`, key `data_dir`); the Docker image sets `/data` (SV-02.4). Reason: SV-01.8 starts the binary with no settings and expects a folder it can create; a relative default keeps a local run self-contained and is what `config.example.toml` documents.
- D3 (2026-12-13, adviser): SV-01 opens SQLite only (`migrations/sqlite/`); PostgreSQL and its `migrations/postgres/` folder, with the test that both folders have the same versions, come with SV-07. The database setting (`DBTABLESKETCH_DATABASE_URL`) is read here but only SQLite values are accepted until SV-07 (any other value stops the binary, as SV-01.6). Reason: no instance holds data before the first server release, so D6's "two from the first migration" holds as long as SV-07 lands before that release.
- D4 (2026-12-13, adviser): "no user exists" (SV-01.8's redirect, SV-03.1's rule) needs a `users` table now; part 4's first migration creates it with only what SV-04 will need first (id, email, password hash, role, created and updated times), and SV-04 adds columns in its own migrations. The API's `setup_required` 409 (SV-03.1's second half) stays with SV-03.

- D5 (2026-12-13, part 1): clap parses only the flags (no `env` feature), and each argument's help gets ` [env: DBTABLESKETCH_<KEY>] [default: <default>]` appended by `config::command()` from `SETTING_DEFINITIONS`, so `--help` looks like clap's own and tests pass the environment as a map. Reason: clap's `env` reads the process environment at parse time, which tests cannot set (`set_var` is `unsafe`, the workspace forbids it) and which would name the flag for a bad variable.
- D6 (2026-12-13, part 1): every settings error exits with code 2 (`SETTINGS_ERROR_EXIT_CODE`, the same as clap's usage errors); an empty `DBTABLESKETCH_...` variable counts as not set; `config` inside the settings file is refused like an unknown key. Reason: one code for "the settings are wrong", and an empty variable from a compose file should not stop the binary.
- D7 (2026-12-13, part 2): the request line is a small `axum::middleware::from_fn` (`logging::log_request`), not tower-http's `TraceLayer`; its message is `request answered` and `duration_ms` is a float rounded to the microsecond. Text logs have no colours (tracing-subscriber without `ansi`), since they go to a container log or a file. `tokio` is a dev dependency for now (nothing in the library uses it; clippy warns on an unused dependency); part 5 moves it to `[dependencies]` with the features the listener needs. Reason: fewer features and one place for the line's fields.

## Handoff

- Done: part 2. `src/state.rs`: `#[derive(Clone)] pub struct AppState {}` (no fields yet; tests build it as `AppState {}`). `src/error.rs`: `AppError::{NotFound { message }, Internal(Box<dyn Error + Send + Sync>)}`, `AppError::internal(cause)`, `code()`, `status()`, `INTERNAL_ERROR_MESSAGE` ("Something went wrong on the server."); `into_response` answers `{"error":{"code":...,"message":...}}` and logs an internal cause with `tracing::error!(cause = %cause, ...)` first. Codes so far: `not_found` (404), `internal` (500); a new code is one more variant with its arm in `code()`, `status()` and `public_message()`. `src/routes.rs`: `app_routes()` nests `api_routes()` at `/api` and falls back to a plain 404 (part 3 replaces `unknown_page` with the app); `api_routes()` has only its fallback, `AppError::NotFound` with "No API endpoint at <path>" (from `OriginalUri`, so the path keeps `/api`). A feature router is merged into `api_routes()` (`.merge(features::<name>::routes())`). `src/lib.rs`: `build_router(state)` and `with_common_layers(router)`: the request line middleware, then `SetResponseHeaderLayer::overriding` for `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`, outermost; apply it last, since layers only cover routes already added. `src/logging.rs`: `log_subscriber(format, level, writer) -> Box<dyn Subscriber + Send + Sync>` (JSON flattens the event's fields to the top level, no span fields), `impl From<LogLevel> for tracing::Level`, `REQUEST_LOG_TARGET` (`dbtablesketch::request`), `log_request` (fields `method`, `path` without the query, `status`, `duration_ms`).
- Tests: `tests/router.rs`, 7 tests (SV-01.2 x1, SV-01.10 x3: text, JSON, none at `warn`; SV-01.11 x2; SV-01.12 x1). Logs are captured with `CapturedLogs` (an `Arc<Mutex<Vec<u8>>>` implementing `Write` and `MakeWriter`), installed with `tracing::subscriber::set_default` inside a `#[tokio::test]`; `router_with_test_routes()` wraps a 200 route and a failing route in `with_common_layers`. Ten repeated local runs all passed.
- `.config/nextest.toml`: a `[[profile.default.overrides]]` gives `threads-required = "num-test-threads"` to the only test that measures time against a budget, `auto_layout_lays_out_the_budget_table_count_within_the_budget` (`dbtablesketch-core`, CR-03.10; the grep found no other); nextest's docs (per-test overrides, precedence) confirm the `ci` profile falls back to the default profile's overrides.
- Dependencies (exact): `axum =0.8.9` (no default features; json, original-uri), `tower-http =0.7.1` (set-header), `tracing =0.1.44` (std), `tracing-subscriber =0.3.23` (fmt, json, std), `serde_json =1.0.157`, `thiserror =2.0.21`; dev: `tokio =1.54.2` (rt, macros; D7), `tower =0.5.3` (util), `http-body-util =0.1.5`. `crate-licenses.ts` passes (69 crates), `exact-crate-pins.ts` and `core-has-no-io.ts` pass, `acceptance.ts` SV-01: 7 / 12. No CI job added or renamed.
- Local checks: fmt, clippy `-D warnings`, `cargo test -p dbtablesketch-server --locked` (21 passed), `bun run format:check` and `lint` pass; `bun run check`'s web typecheck fails locally only for the missing generated `wasm-modules/` (as in part 1). `cargo clean` ran. CI on `11f21cd`: 27 of 30 check runs passed, the 3 rust jobs (Linux, macOS, Windows; 251 tests, the timing test alone in 0.353 s) among them. `performance` failed (and so `passed`; `acceptance` skipped behind it), not caused by this part, which changes no frontend file: PF-01.5 (2,000 tables with a lasso) on the first run, and after one re-run PF-01.5 twice and PF-03.1 (1 MB SQL import in 1081 ms against 1000), the known near-flakes on a slow runner. The README commit after it runs CI again; see its check runs.
- For part 3: add the assets port to `AppState` as an `Arc<dyn ... + Send + Sync>` field and replace `routes::unknown_page` with the app's files; keep `with_common_layers` as the last call in `build_router`. For part 5: `logging::log_subscriber(settings.log_format, settings.log_level, std::io::stdout)` is what `main` installs globally; move `tokio` to `[dependencies]` and add axum's `http1` and `tokio` features for `axum::serve`.
- Files: `Cargo.lock`, `.config/nextest.toml`, `crates/dbtablesketch-server/{Cargo.toml, src/lib.rs, src/state.rs, src/error.rs, src/routes.rs, src/logging.rs, tests/router.rs}`, this README.
- Left: parts 3 to 5.
- Decisions: D1 to D7.
- Open questions: none.
