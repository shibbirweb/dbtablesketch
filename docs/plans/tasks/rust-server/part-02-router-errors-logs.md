# Part 2: the router, API errors, security headers and request logs (SV-01.2, SV-01.10, SV-01.11, SV-01.12)

## Goal

`build_router(state)` in `lib.rs` with `AppState`, one `AppError: IntoResponse` whose API errors answer `{"error":{"code":...,"message":...}}` with a stable code (SV-01.11), an unknown `/api/` path answering 404 `not_found` (SV-01.2, API half), `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` on every response (SV-01.12), and one log line per request with method, path without its query string, status and duration, as text or JSON (SV-01.10, request lines; the startup line is part 5's).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 1 left).
2. `docs/plans/10-architecture.md`, "Server patterns" and "Rust server" only.
3. `docs/plans/acceptance/07-platform.md`, SV-01.2, SV-01.10, SV-01.11 and SV-01.12 only.
4. `crates/dbtablesketch-server/src/` (part 1's files).

## Known facts

1. Detailed by the adviser just before this part starts, from part 1's Handoff. Outline: axum and tokio (exact versions), tower-http for the headers (`SetResponseHeaderLayer`) and the request span (`TraceLayer`) or a small middleware; `tracing-subscriber` with `fmt` text and `json`, the level from `log_level`. SV-01.11's 500 test uses a test route or port that fails, and checks the body holds only `internal` and a generic message while the captured log line holds the cause. Tests run the real router with a test `AppState` (`tower::ServiceExt::oneshot`), no listener.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/rust-server`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke.

## Done when

- When the SV-01.2 (API), SV-01.10 (request lines), SV-01.11 and SV-01.12 tests pass in CI on all three operating systems, and every check on the head commit passes.

## Review before ending

- Handlers hold no rules; one `AppError`; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the error codes, how a feature router is merged, how tests capture logs).
