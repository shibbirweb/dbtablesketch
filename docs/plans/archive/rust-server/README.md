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
- [x] Part 4 App database and health (SV-01.4, SV-01.8), 2026-12-13
- [x] Part 5 The binary and shutdown (SV-01.1, SV-01.9, SV-01.10), 2026-12-13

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
- D11 (2026-12-13, part 4): the writer pool keeps its one connection for the life of the process (`min_connections(1)`, no idle timeout or lifetime), and the readers (4 connections, `read_only(true)`) open only after the migrations and set no journal mode: the file is already WAL, and a live writer keeps the `-wal` and `-shm` files read-only connections need. Both pools wait at most `SQLITE_BUSY_TIMEOUT` (5 s) for a connection or a lock, so a stuck database answers health 503 within about 5 s instead of sqlx's default 30. Reason: D6's one writer connection, and a health check that answers in time for Docker.
- D12 (2026-12-13, part 4): sqlx's `sqlite-bundled` feature instead of `sqlite` (which also turns on load-extension, deserialize and unlock-notify), so SQLite is compiled in and nothing else; `macros` stays for `sqlx::migrate!` only. The `HealthCheck` port is in `features/health/mod.rs` (the part's file list has no `repository.rs` for health); `SetupState` is in `features/auth/repository.rs`. With `sqlite://<path>`, the file's folder is created too, next to the data folder. The redirect is checked before the app's build, so a server without the app redirects `/` to `/setup`, which then answers D8's 503.
- D13 (2026-12-13, part 5): the binary tests pick a free port by binding `127.0.0.1:0` and closing that listener, then pass the port with `--port` or `DBTABLESKETCH_PORT`, instead of part 5's `--port 0`: port 0 is refused by SV-01.6 (part 1's test of `DBTABLESKETCH_PORT=0`), and allowing it would change that criterion. Another process taking the port in the few milliseconds between would fail the test at startup; accepted.
- D14 (2026-12-13, part 5): the request held in flight for SV-01.9 is `GET /api/test/slow/{milliseconds}` (`routes::SLOW_TEST_PATH`, a path parameter since axum's `query` feature is not compiled in), routed only under `#[cfg(debug_assertions)]`, so the release binary never has it. Tests talk HTTP/1.1 over a plain `TcpStream` (`Connection: close`, about 40 lines) instead of adding a client crate.
- D15 (2026-12-13, part 5): `dbtablesketch_server::serve(listener, router, signal)` runs axum's graceful shutdown and, once the signal arrives, waits at most `SHUTDOWN_GRACE_PERIOD` (8 s, leaving room inside SV-01.9's 10) and returns `ServeOutcome::{Finished, GracePeriodOver}`; on `GracePeriodOver` the binary logs a warning and still exits 0. After serving it closes the database (`SqliteDatabase::close`, readers then writer, so the WAL is checkpointed) and logs `stopped`. Log messages: `listening` (startup line: `version`, `address` from `local_addr()`, `data_dir` made absolute with `std::path::absolute`), `shutting down: ...` (field `signal`: `SIGTERM` or `Ctrl+C`), `every request answered`, `stopped`. A database that cannot be opened or an address that cannot be bound prints `dbtablesketch: <message>` to stderr and exits 1; logs go to stdout.

## Handoff

- Done: part 5, so every part. `src/main.rs` is `#[tokio::main]`: settings (exit 2), the global log subscriber on stdout, `run(&settings)` (open the database, bind `host:port`, the `listening` line, a warning when the build has no app, `serve` until `shutdown_signal()`, close the database), exit 0 or 1 with `dbtablesketch: <message>` (D15). `src/lib.rs` gained `serve`, `ServeOutcome` and `SHUTDOWN_GRACE_PERIOD` (8 s). `src/routes.rs` gained the debug-only `GET /api/test/slow/{milliseconds}` (D14). `SqliteDatabase::close` in `src/infrastructure/db/sqlite.rs` (a file the part did not list; four lines). `tokio =1.54.2` moved to `[dependencies]` with `macros`, `net`, `rt-multi-thread`, `signal`, `sync`, `time`; axum gained `http1` and `tokio`. No dev dependency added.
- How the binary is tested: `tests/binary.rs` starts `CARGO_BIN_EXE_dbtablesketch` with JSON logs, a free port (D13), a fresh data folder and every `DBTABLESKETCH_` variable of the test runner removed; a thread parses stdout lines as JSON, the test waits for the `listening` line and reads the address from it; a `RunningServer` guard kills the child on drop. Tests: SV-01.1 x2 (flags, then environment: health 200 JSON, `/setup` 200 `text/html` when the build has the app or D8's 503 when not, `/` 303 to `/setup`), SV-01.8 (only the port set, working directory a fresh folder: `data/dbtablesketch.sqlite3` created, health 200, `/` 303 to `/setup`), SV-01.10 (`level`, `version`, `address`, `data_dir`, then the binary's own `request answered` line), SV-01.9 x2 `#[cfg(unix)]` (a 3 s request in flight, `kill -TERM` or `kill -INT`, the `shutting down` line names the signal, new connections refused within 1 s, the request answers 200, exit 0 within 10 s of the signal).
- Local checks: `cargo fmt --all --check`, `cargo clippy --workspace --all-targets --locked -- -D warnings`, `cargo test -p dbtablesketch-server --locked` (43 passed, 6 in `binary.rs`, 3.9 s), `crate-licenses.ts` (211 crates), `exact-crate-pins.ts`, `core-has-no-io.ts`, `no-em-dash.ts`, `bun run format:check` pass; `acceptance.ts` SV-01: 12 / 12 criteria have tests; `cargo clean` ran. CI on `38f1e00`: rust (windows-latest) failed clippy (`ExitStatus` and `SHUTDOWN_MESSAGE_START` unused there, used only by the Unix-only shutdown tests), fixed with `#[cfg(unix)]` in the next commit; performance missed PF-01.5 (2,000 tables, lasso and presentation) and PF-03.1 (1 MB import), the known near-flakes, with no browser code changed; every other check passed.
- For the adviser's fold: SV-01.1 to SV-01.12 all have tests (SV-01.1's `GET /` 200 `text/html` is part 3's router test over the fixture build; the binary test sees D8's 503 in CI since the rust job does not build the app). No CI job added or renamed. No `CHANGELOG.md` line (Rules). The pull request #720 description and ready state come after CI passes.
- Files: `Cargo.lock`, `crates/dbtablesketch-server/{Cargo.toml, src/main.rs, src/lib.rs, src/routes.rs, src/infrastructure/db/sqlite.rs, tests/binary.rs}`, this README.
- Left: nothing in the plan; the adviser checks, merges and folds.
- Decisions: D1 to D15.
- Open questions: none.
