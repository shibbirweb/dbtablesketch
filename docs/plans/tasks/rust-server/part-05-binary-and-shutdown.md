# Part 5: the binary and graceful shutdown (SV-01.1, SV-01.9, SV-01.10)

## Goal

`dbtablesketch` listens on `host:port` from the settings (default `127.0.0.1:8080`) and serves the app and the API there (SV-01.1, address half); it writes a startup line with the version, listen address and data folder (SV-01.10); on SIGTERM or Ctrl+C it stops accepting connections, finishes the requests in flight and exits 0 within 10 seconds (SV-01.9). Tests start the real binary. The pull request is ready with its description.

## Read first

1. This plan's README (Rules, Decisions, Handoff).
2. `docs/plans/acceptance/07-platform.md`, SV-01.1, SV-01.8, SV-01.9 and SV-01.10 only.
3. `crates/dbtablesketch-server/src/main.rs`, `lib.rs`.

## Known facts

1. Detailed by the adviser just before this part starts. Outline: `axum::serve(...).with_graceful_shutdown(...)` on `tokio::signal::ctrl_c` and, on Unix, SIGTERM; the binary tests start `CARGO_BIN_EXE_dbtablesketch` with `--port 0` or a free port, read the startup line for the address, check `GET /api/health` and `GET /` (SV-01.8 with a fresh temporary data folder), and for SV-01.9 hold one request open (a test-only slow route behind a setting only tests use, or a slow request body) while sending SIGTERM (`#[cfg(unix)]`). The pull request description: what the server does today, "Part of #263", a plain bullet test plan.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/rust-server`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke; once every check passes, `gh pr ready` and the description.

## Done when

- When the SV-01.1, SV-01.8, SV-01.9 and SV-01.10 binary tests pass in CI (SV-01.9 on Linux and macOS), every check on the head commit passes, and the pull request is ready with its description.

## Review before ending

- No test needs a fixed port; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (how the binary is tested, anything left for the adviser's fold).
