# Part 2: the router, API errors, security headers and request logs (SV-01.2, SV-01.10, SV-01.11, SV-01.12)

## Goal

`build_router(state)` in `lib.rs` with `AppState`, one `AppError: IntoResponse` whose API errors answer `{"error":{"code":...,"message":...}}` with a stable code (SV-01.11), an unknown `/api/` path answering 404 `not_found` (SV-01.2, API half), `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` on every response (SV-01.12), and one log line per request with method, path without its query string, status and duration, as text or JSON (SV-01.10, request lines; the startup line is part 5's).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 1 left).
2. `docs/plans/10-architecture.md`, "Server patterns" and "Rust server" only.
3. `docs/plans/acceptance/07-platform.md`, SV-01.2, SV-01.10, SV-01.11 and SV-01.12 only.
4. `crates/dbtablesketch-server/src/` (part 1's files).

## Known facts

1. Part 1 left `lib.rs` with `pub mod config;` and `main` returning after `load_settings` (Handoff). `Settings.log_format` (`Text`, `Json`) and `log_level` (`Trace` to `Error`) are ready for the subscriber. Do not wire the subscriber or a listener into `main` here; part 5 does both (its startup line comes first).
2. Dependencies (exact, Rules): `axum`, `tokio` (`rt`, `macros` for tests; part 5 adds the rest), `tower-http` (`set-header`), `tracing`, `tracing-subscriber` (`fmt`, `json`, `std`, no `ansi` unless the text format needs it, recorded), `serde_json`, `thiserror`; dev: `tower` (`util`, for `ServiceExt::oneshot`), `http-body-util`.
3. Error codes are a closed list in `error.rs`, each a stable snake case string the API promises: `not_found` (404) and `internal` (500) now; later tasks add theirs (`setup_required`, `unauthorized`, ...). `AppError::Internal` carries the cause (`Box<dyn std::error::Error + Send + Sync>`), logs it with `tracing::error!` in `into_response` and answers the generic message "Something went wrong on the server." with none of the cause.
4. Every response, the app's files and errors included, gets the two SV-01.12 headers, so they are a layer over the whole router, applied in one public function that tests reuse: tests build a small router with a failing handler (SV-01.11) and wrap it with the same layers, since layers added inside `build_router` do not cover routes merged afterwards.
5. The request line (SV-01.10): one event per request after the response, target `dbtablesketch::request`, fields `method`, `path` (`uri.path()`, never the query: a test requests `/api/nothing?token=secret` and checks `secret` is not in the line), `status`, `duration_ms`. A small `axum::middleware::from_fn` is simpler than configuring `TraceLayer`; either is fine, recorded.
6. Capturing logs in tests: build the subscriber with a writer the test owns (`MakeWriter` over an `Arc<Mutex<Vec<u8>>>`) and install it with `tracing::subscriber::set_default` in a `#[tokio::test]` (the current thread runtime keeps the whole request on the test's thread). The same builder function, given `std::io::stdout`, is what part 5 installs globally; `LogFormat::Json` gives one JSON object per line (a test parses each line with `serde_json`), and `log_level` filters (a `warn` subscriber writes no request line).
7. The rust job's CI on part 1's commit failed once in `dbtablesketch-core`'s timing test `auto_layout_lays_out_the_budget_table_count_within_the_budget` (533 and 596 ms against 500 in the debug build, passed on the re-run): with the server's tests in the same nextest run, timing tests share the CPU. Make each Rust test that measures time against a budget run alone: a `[[profile.default.overrides]]` in `.config/nextest.toml` with a filter naming them (find them with `grep -rn "Instant::now" crates/*/tests crates/*/src`) and `threads-required = "num-test-threads"`; check the `ci` profile applies it (nextest reads a profile's overrides, then the default profile's) and record the list.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `src/lib.rs`, `src/state.rs`, `src/error.rs`, `src/routes.rs`, `src/logging.rs`, `tests/router.rs`, `.config/nextest.toml`, `Cargo.lock`, this plan's README.

1. `state.rs`: `#[derive(Clone)] pub struct AppState {}` with a doc comment saying ports arrive as `Arc<dyn Trait + Send + Sync>` fields (parts 3 and 4); a `test_state()` is not needed yet.
2. `error.rs`:

   ```rust
   #[derive(Debug, thiserror::Error)]
   pub enum AppError { #[error("not found")] NotFound { message: String }, #[error("internal: {0}")] Internal(Box<dyn std::error::Error + Send + Sync>) }
   impl AppError { pub fn code(&self) -> &'static str; pub fn status(&self) -> StatusCode; pub fn internal(cause: impl Into<Box<...>>) -> Self }
   impl IntoResponse for AppError  // {"error":{"code":...,"message":...}}; Internal logs the cause first
   ```
3. `routes.rs`: `pub fn api_routes() -> Router<AppState>` (no routes yet but its `fallback` answering `AppError::NotFound` with "No API endpoint at <path>"), nested at `/api`; the rest of the paths answer a plain 404 until part 3 serves the app.
4. `lib.rs`: `pub fn build_router(state: AppState) -> Router` and `pub fn with_common_layers(router: Router) -> Router` (the request line middleware and the two headers, outermost so errors get them too).
5. `logging.rs`: `pub fn log_subscriber<W: for<'writer> MakeWriter<'writer> + Send + Sync + 'static>(format: LogFormat, level: LogLevel, writer: W) -> Box<dyn Subscriber + Send + Sync>`.
6. `tests/router.rs`, each with `// AC:` above it: `SV-01.2` unknown `/api/` paths (`/api/nothing`, `/api/diagrams/x/y`) answer 404 with `code` `not_found` and a JSON body; `SV-01.11` the error body shape for `not_found`, and the failing handler's 500 with `internal`, the generic message, no cause in the body and the cause in the captured log; `SV-01.12` both headers on a 200 (a test route), a 404 and a 500; `SV-01.10` one request line with the four fields and no query string, text and JSON, and none at `warn`.
7. `.config/nextest.toml` (fact 7).

## Steps

1. `git pull` on `feat/rust-server`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (30 check runs) and fix what this part broke.

## Done when

- When the SV-01.2 (API), SV-01.10 (request lines), SV-01.11 and SV-01.12 tests pass in CI on all three operating systems, and every check on the head commit passes.

## Review before ending

- Handlers hold no rules; one `AppError`; no em-dash characters; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the error codes, how a feature router is merged, how tests capture logs).
