# Part 4: the daily check

## Goal

A background task started with the server: in `daily` mode it checks soon after start and then at most once every 24 hours through the service of part 3, never twice in 24 hours after a failure, and stops asking when the mode changes to `off`; driven by the fake clock in tests (SV-08.4).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-08.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The server shuts down gracefully (SV-01); the task must stop with it. Tests never sleep in real time: the task waits through a port the fake clock can advance (recorded as a Decision).
2. `check_if_due` already holds every rule: it asks only in `daily` mode and reuses any outcome younger than 24 hours, a failure included (D8). The task only has to call it on a short beat; it never decides on its own whether to ask.
3. `FixedClock::set` moves the fake clock; `RecordingReleaseSource::request_count` counts requests. tokio has the `time` feature but not `test-util`; do not add it (the waiting goes through the port below instead).

## Code

1. New `src/features/update_check/daily_check.rs` (add `pub mod daily_check;` to `mod.rs`):
   - `pub const DAILY_CHECK_BEAT: Duration = Duration::from_secs(60 * 60);` (one hour: a change to `daily` is picked up within the hour; the 24-hour limit stays in `check_if_due`).
   - Port `#[async_trait] pub trait CheckTimer: Send + Sync { async fn wait(&self, length: Duration); }` and the real adapter `TokioCheckTimer` (calls `tokio::time::sleep`), in the same file (only one adapter, no I/O beyond the timer).
   - `pub async fn run_daily_checks(service: UpdateCheckService, timer: Arc<dyn CheckTimer>) -> !` (or `-> ()` with `loop`): `loop { if let Err(error) = service.check_if_due().await { tracing::warn!(%error, "the daily update check could not read the settings"); } timer.wait(DAILY_CHECK_BEAT).await; }`. The first call happens at once, so the check runs soon after start. A settings read error never ends the loop.
   - `pub fn start_daily_checks(state: &AppState) -> tokio::task::JoinHandle<()>`: `tokio::spawn(run_daily_checks(UpdateCheckService::from_ref(state), Arc::new(TokioCheckTimer)))`.
2. `src/main.rs` `run`: after the startup line and warnings, `let daily_checks = start_daily_checks(&state);` (before `build_router(state)` moves it; clone if needed). After `serve` returns (both outcomes) and before `database.close()`: `daily_checks.abort();` so the task stops with the server and never touches a closed pool (SV-01.9). Only `serve` starts it: `reset-password` and `healthcheck` never do.
3. Tests, new `tests/update_check_daily.rs` (add it to `databaseTestFiles` in `scripts/ci/server-tests-on-both-databases.ts`, as part 3 did for `update_check_api`):
   - Copy `TestServer`'s state building from `update_check_api.rs` (or move the shared part into `tests/common/mod.rs` if it is more than a few lines; keep `update_check_api.rs` passing).
   - Fake `ClockAdvancingTimer { clock: Arc<FixedClock>, hours_left: Mutex<u32>, finished: Notify }`: each `wait(length)` moves the clock forward by `length`, takes the length off the budget and returns; once the budget is spent it calls `finished.notify_one()` and then waits forever (`std::future::pending().await`).
   - `// AC: SV-08.4` above `#[tokio::test] async fn sv_08_4_the_daily_check_asks_once_a_day()`: mode `daily`, a stable build, a source answering a release; spawn `run_daily_checks` with a 72-hour budget (72 beats), await `finished.notified()`, `abort` the handle; assert `request_count() == 3` (at 0, 24 and 48 hours).
   - `// AC: SV-08.4` above `async fn sv_08_4_the_daily_check_never_asks_in_off_or_manual_mode()`: for `off` and `manual`, the same 72-hour run gives 0 requests.
   - `// AC: SV-08.4` above `async fn sv_08_4_a_failure_waits_a_day_before_the_next_daily_request()`: a source answering `Unreachable` then a release; a 30-hour run gives 2 requests (0 and 24 hours), not 30.
   - `// AC: SV-08.4` above `async fn sv_08_4_turning_the_mode_off_stops_the_daily_check()`: a 24-hour budget in `daily` gives 1 request; then set the mode to `off` through the instance settings port (or the admin `PATCH`), spawn again with another 72 hours from the moved clock: still 1 request. Markers go above the `#[tokio::test]` line, never inside the body.
4. Every loop and test name says what it does; no `tokio::time::pause`, no real sleeps in tests.

## Steps

1. `git pull` on `feat/update-check`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-08.4 tests pass in CI (three days on the fake clock give 3 requests; `off` gives none) and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
