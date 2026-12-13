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
- [x] Part 3 The embedded app (SV-01.1 to SV-01.3), 2026-12-13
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

- D8 (2026-12-13, part 3): a server built without the app (no `index.html` in `apps/web/build` at compile time; rust-embed's `allow_missing`) answers every page path 503 with the plain text `routes::APP_NOT_BUILT_MESSAGE` ("This server was built without the app: build apps/web first."), a missing `/_app/` file still 404, and `/api/` as usual; part 5's startup logs a warning when `assets.file("index.html")` is `None`. Reason: the rust job on three operating systems never builds the app, and SV-02's Docker build always builds it first with an empty base path.
- D9 (2026-12-13, part 3): `CompressionLayer::new()` (gzip and br, the only compression features compiled in, tower-http's default predicate: bodies over 32 bytes, no images except SVG) sits in `with_common_layers`, innermost, so API answers (the diagram documents of SV-05) are compressed too, not only the app's files. Reason: one place for every response; no answer mixes a secret with reflected input in its body (sessions travel in cookies).
- D10 (2026-12-13, part 3): `EmbeddedFolder` refuses a path with an empty, `.` or `..` segment or a backslash before it asks rust-embed, so a debug build, which reads the folder from disk, never serves a file outside it. Such paths fall through to the page (or the `/_app/` 404).

## Handoff

- Done: part 3. `src/assets.rs`: the port `pub trait AppAssets: Send + Sync { fn file(&self, path: &str) -> Option<AppFile>; }` (path relative to the build folder, no leading `/`), `AppFile { pub bytes: Cow<'static, [u8]> }`, `INDEX_FILE` (`index.html`), `IMMUTABLE_FOLDER` (`_app/immutable/`), `content_type_for(path)` and `cache_control_for(path)` (the tables of part 3's facts 6). The adapter is generic: `EmbeddedFolder<Folder: RustEmbed>` (`EmbeddedFolder::<Folder>::new()`, D10's path check), and `pub type EmbeddedApp = EmbeddedFolder<AppBuild>` with `#[derive(RustEmbed)] #[folder = "../../apps/web/build"] #[allow_missing = true] pub struct AppBuild` (embedded in release, read from disk in debug). `src/state.rs`: `AppState { pub assets: Arc<dyn AppAssets> }` and `AppState::with_embedded_app()` for `main` (part 4 adds its ports to both). `src/routes.rs`: `app_routes()` falls back to `get(serve_app_path)` (405 for other methods, `HEAD` as `GET`): the file at the path when it exists, else plain 404 under `_app/`, else `serve_page(&state)`, the one function that decides what a page path answers (part 4 puts the `/setup` redirect there, before `index.html`); `serve_page` answers 503 `APP_NOT_BUILT_MESSAGE` without an app (D8). `file_response(path, file)` sets `Content-Type` and `Cache-Control`. `src/lib.rs`: `pub mod assets`, and `with_common_layers` now starts with `CompressionLayer::new()` (D9); `build_router` still ends with it.
- Base path: none in the server. A plain `bun run build` in `apps/web` (`PUBLIC_BASE_PATH` empty, `adapter-static` with `fallback: "index.html"`) is the server's build, served from `/`; no app change was needed.
- Tests: `tests/common/mod.rs` (`FixtureBuild` over `tests/fixtures/app-build/` and `fixture_state()`, also used by `tests/router.rs`, whose SV-01.12 test now expects 200 for `/d/some-id` and 404 for a missing `/_app/` file). `tests/app.rs`, 7 tests: SV-01.1 x1, SV-01.2 x1 (page paths, `/_app/` 404s, the JSON `/api/` 404, `/favicon.svg`), SV-01.3 x3 (content types, both cache headers, gzip/br/none with `Vary`), plus `page_paths_answer_only_get_and_head` and `a_server_built_without_the_app_answers_pages_503` (D8). Unit tests in `assets.rs`: 2. The fixtures are Prettier-clean and the `.wasm` one is binary (`.gitattributes`).
- Dependencies (exact): `rust-embed =8.14.0` (no default features), `tower-http` gains `compression-br` and `compression-gzip`. `crate-licenses.ts` passes (104 crates), `exact-crate-pins.ts` and `core-has-no-io.ts` pass, `acceptance.ts` SV-01: 9 / 12. `cargo check --release` compiles without `apps/web/build`. No CI job added or renamed.
- Local checks: fmt, `cargo clippy --workspace --all-targets --locked -- -D warnings`, `cargo test -p dbtablesketch-server --locked` (30 passed), `bun run format:check` and `lint` pass. `cargo clean` ran. CI on `7dcd4af`: all 30 check runs passed (the 3 rust jobs on Linux, macOS and Windows, performance, CodeQL and acceptance among them). The README commit after it, which changes only this file, runs CI again.
- For part 4: `serve_page` is the place for the redirect; `AppState` gains its ports next to `assets` and `with_embedded_app()` becomes the constructor from the open database. For part 5: `main` builds `AppState::with_embedded_app()`, warns when `state.assets.file(INDEX_FILE)` is `None` (D8); `logging::log_subscriber(settings.log_format, settings.log_level, std::io::stdout)` is what it installs; move `tokio` to `[dependencies]` and add axum's `http1` and `tokio` features for `axum::serve`.
- Files: `Cargo.lock`, `crates/dbtablesketch-server/{Cargo.toml, src/assets.rs, src/state.rs, src/routes.rs, src/lib.rs, tests/app.rs, tests/common/mod.rs, tests/router.rs, tests/fixtures/app-build/...}`, this README.
- Left: parts 4 and 5.
- Decisions: D1 to D10.
- Open questions: none.
