# Part 5: the binary and graceful shutdown (SV-01.1, SV-01.9, SV-01.10)

## Goal

`dbtablesketch` listens on `host:port` from the settings (default `127.0.0.1:8080`) and serves the app and the API there (SV-01.1, address half); it writes a startup line with the version, listen address and data folder (SV-01.10); on SIGTERM or Ctrl+C it stops accepting connections, finishes the requests in flight and exits 0 within 10 seconds (SV-01.9). Tests start the real binary. The pull request is ready with its description.

## Read first

1. This plan's README (Rules, Decisions, Handoff).
2. `docs/plans/acceptance/07-platform.md`, SV-01.1, SV-01.8, SV-01.9 and SV-01.10 only.
3. `crates/dbtablesketch-server/src/main.rs`, `lib.rs`.

## Known facts

1. What `main` does after part 4 (README Handoff): it loads the settings and returns. Now, in order: load the settings (exit 2 on a bad one, part 1); install `logging::log_subscriber(settings.log_format, settings.log_level, std::io::stdout)` globally; open the app database (part 4's opener; on failure print `dbtablesketch: <message>` and exit 1, recorded); build the state with the embedded app; bind a `tokio::net::TcpListener` on `host:port`; write the startup line; warn when the build has no app (`state.assets.file(INDEX_FILE)` is `None`, D8); `axum::serve(listener, build_router(state)).with_graceful_shutdown(shutdown_signal())`; exit 0. `tokio` moves to `[dependencies]` (`rt-multi-thread`, `macros`, `net`, `signal`) and axum gains `http1` and `tokio`.
2. The startup line (SV-01.10): one `info` event after binding, with `version` (`CARGO_PKG_VERSION`), `address` (the listener's `local_addr()`, so `--port 0` shows the real port) and `data_dir`; SV-07.8 will add the database to it. Tests read the address from this line (JSON format is the easiest to parse: `DBTABLESKETCH_LOG_FORMAT=json`).
3. Shutdown (SV-01.9): `shutdown_signal()` waits for `tokio::signal::ctrl_c()` or, on Unix, `tokio::signal::unix::signal(SignalKind::terminate())`; axum's graceful shutdown stops accepting and lets requests in flight finish; log a line when the signal arrives and when the server has stopped. Add a hard limit so the process exits within 10 seconds even if a connection never finishes (for example `tokio::time::timeout` around the serve future after the signal, then exit 0 with a warning; recorded).
4. A request in flight for SV-01.9's test needs a handler that takes time. No route is slow today. Recommended: a route that exists only in debug builds (`#[cfg(debug_assertions)]`, so a release binary, the one users run, never has it), for example `GET /api/test/slow?milliseconds=2000`, added in `api_routes()`; integration tests run the debug binary. Record it; if a cleaner way is found (for example a request whose body is still arriving, if hyper counts it as in flight), use that and record why.
5. Binary tests (`tests/binary.rs`) start `env!("CARGO_BIN_EXE_dbtablesketch")` with `--port 0`, a fresh `--data-dir` under `CARGO_TARGET_TMPDIR` that does not exist yet, and JSON logs; read stdout until the startup line; talk HTTP with a small client (a dev-dependency such as `reqwest` with `rustls`, exact, or a few lines over `TcpStream`: pick the smaller, recorded); always kill the child when a test ends (a guard with `Drop`). Tests: `SV-01.1` the API and the app answer on the one address the startup line names, set with `--host`/`--port` and again with `DBTABLESKETCH_HOST`/`DBTABLESKETCH_PORT` (`GET /` answers 503 without an app build in CI, D8, or a redirect, never a refused connection); `SV-01.8` the folder and its `dbtablesketch.sqlite3` are created, `GET /api/health` answers 200, `GET /` redirects to `/setup`; `SV-01.10` the startup line has the version, address and data folder; `SV-01.9` (`#[cfg(unix)]`) a slow request in flight, then SIGTERM (`kill -TERM <pid>` through `std::process::Command`, since `unsafe` is forbidden), the request completes with 200, new connections are refused, and the process exits 0 within 10 seconds; the same with SIGINT for Ctrl+C.
6. The pull request description (`gh pr edit 720 --body-file <file in ~/prefetch/dbtablesketch/rust-server/>`, then `gh pr ready 720` once every check passes): what the server does after this pull request in a few short paragraphs (settings, router and errors, the embedded app, the SQLite app database and health, first-run redirect, shutdown; what waits for SV-02 to SV-07), "Part of #263", never "Closes #263", and "Test plan" as plain bullets naming the rust job on three operating systems and the SV-01 criteria. No em-dash characters.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `src/main.rs`, `src/lib.rs` (a `serve` or `run` function `main` calls, if that keeps `main` small), `src/routes.rs` (the debug-only route, fact 4), `tests/binary.rs`, `Cargo.lock`, this plan's README.

1. `main.rs` (fact 1) with `#[tokio::main]`, the startup line (fact 2) and `shutdown_signal()` (fact 3).
2. The slow route (fact 4).
3. `tests/binary.rs` (fact 5), each test with `// AC:` above it.
4. The pull request description and ready (fact 6), after CI passes.

## Steps

1. `git pull` on `feat/rust-server`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke; once every check passes, `gh pr ready` and the description.

## Done when

- When the SV-01.1, SV-01.8, SV-01.9 and SV-01.10 binary tests pass in CI (SV-01.9 on Linux and macOS), every check on the head commit passes, and the pull request is ready with its description.

## Review before ending

- No test needs a fixed port; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (how the binary is tested, anything left for the adviser's fold).
