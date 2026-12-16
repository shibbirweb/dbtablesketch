# Part 3: the check service and its API

## Goal

`UpdateCheckService` with the mode from the instance settings, the running build (part 1), the `ReleaseSource` (part 2) and the `Clock`: `check_now` for `POST /api/instance/update-check` (one request, the result cached 24 hours, a failure remembered with its time so no request until the next click or daily check) and the last result for `GET /api/instance/update-check`; `off` and a development build never ask; both routes answer 403 `forbidden` to anyone but the admin (SV-08.2 server half, SV-08.3, SV-08.7, SV-08.8).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-08.
3. `crates/dbtablesketch-server/src/features/update_check/{mod.rs, offer.rs, build.rs, source.rs}` (parts 1 and 2) and `src/infrastructure/github_releases.rs` (`GithubReleases::new`, `GITHUB_API_URL`).
4. `crates/dbtablesketch-server/src/features/instance/{service.rs, handlers.rs, routes.rs, dto.rs, settings.rs}`: `InstanceSettingsService` with `FromRef<AppState>`, `require_admin`, `read()` giving `InstanceSettings.update_check: UpdateCheckMode`, the handler shape with `CurrentUser`.
5. `crates/dbtablesketch-server/src/state.rs` (`AppState`), `src/main.rs` and `src/lib.rs` (where the state is built), `src/error.rs` (`AppError`, `Forbidden`).
6. `crates/dbtablesketch-server/tests/common/mod.rs` (`fixture_state_with`, `FixedClock::at` and `set`, `RecordingReleaseSource`, `published_release`) and `tests/instance_settings.rs` (how a test signs in as the admin and as another user and calls the API).

## Known facts

1. The instance settings service already has `require_admin` (`features/instance/service.rs`) and the `update_check` mode (`settings.rs`, `UpdateCheckMode`); the state lives in memory (D4).
2. Part 2's Handoff: `main` builds `GithubReleases::new(GITHUB_API_URL.to_owned(), user_agent(&running_build()))`; tests use `RecordingReleaseSource::answering` / `answering_in_order` and `request_count()`, with `FixedClock::set` to move time.
3. The cache rule (SV-08.3): a successful result is answered again without a request for 24 hours after it was fetched; after 24 hours the next check asks again. The failure rule (SV-08.7): a failed check is remembered with its time and answered as "could not check" with that time; no request is made again until the next Check for updates click or the next daily check (part 4). A click after a failure therefore asks again at once (a click is the admin asking), while the daily check waits 24 hours (part 4 counts one request in the 23 hours after a failure).
4. `off` never asks: `POST` in `off` mode answers without a request (a 409 or a body saying the check is off, recorded), and nothing else in this part makes a request. A development build never asks (`should_ask_github` false) and answers the `DevelopmentBuild` kind.

## Code

1. `features/update_check/service.rs`:
   ```
   pub struct UpdateCheckState { last: Mutex<Option<CheckOutcome>> }     // in memory (D4), shared in AppState as Arc
   enum CheckOutcome { Answered { offer: UpdateOffer, checked_at }, Failed { problem: ReleaseSourceProblem, checked_at } }
   #[derive(Clone)] pub struct UpdateCheckService { settings: InstanceSettingsService or its repository,
       source: Arc<dyn ReleaseSource>, clock: Arc<dyn Clock>, build: RunningBuild, state: Arc<UpdateCheckState> }
   impl FromRef<AppState> for UpdateCheckService
   pub const CACHE_LENGTH: Duration = 24 hours
   pub async fn check_now(&self) -> Result<UpdateCheckResult, AppError>
       mode off → UpdateCheckResult::Off (no request)
       !should_ask_github(build) → DevelopmentBuild (no request)
       last Answered within CACHE_LENGTH → that (no request)
       otherwise one fetch → Answered(offer_for(..)) or Failed(problem); store with clock.now()
   pub async fn last_result(&self) -> Result<UpdateCheckResult, AppError>   // never asks
   pub(crate) async fn check_if_due(&self)   // for part 4: like check_now, but after a failure waits CACHE_LENGTH too
   ```
   Log a failed check once at `warn` with the problem's `Display` (never the body).
2. `features/update_check/dto.rs`, the answer both routes give (snake_case JSON):
   ```
   { "mode": "off"|"manual"|"daily", "running_version": "...", "channel": "stable"|"beta"|"dev",
     "install_method": "docker"|"binary"   // from DBTABLESKETCH_INSTALL_METHOD read once at start (docker when it is "docker"), for part 5's command
     "result": null
             | { "kind": "development_build" }
             | { "kind": "latest", "checked_at": RFC 3339 }
             | { "kind": "newer_release", "checked_at", "version", "published_at", "notes", "url" }
             | { "kind": "failed", "checked_at" } }
   ```
   `notes` is the release body as plain text; the page shows it as text (part 5).
3. `handlers.rs` and `routes.rs`: `GET /api/instance/update-check` (the last result, no request) and `POST /api/instance/update-check` (`check_now`), both `require_admin` first, so another user gets 403 `forbidden` and nothing runs; merged into the API router next to `instance_routes()`.
4. `AppState` gains `release_source: Arc<dyn ReleaseSource>`, `running_build: RunningBuild`, `update_check: Arc<UpdateCheckState>` and `install_method`; `main`/`lib` build the real ones (part 2's line); `fixture_state_with` gets the recording fake answering a release list, a stable `RunningBuild` (for example `0.2.0`) and an empty state, with a way for a test to put its own source and build (a builder or public fields; follow how other tests swap ports).
5. Tests, new `tests/update_check_api.rs` (`// AC: <ID>` above each), each with the recording fake and `FixedClock`:
   - SV-08.2: mode `off`: move the clock three days, `GET` and `POST`; the fake's `request_count()` is 0 and the answer has `result` null and the running version and channel.
   - SV-08.3: mode `manual`: `POST` gives one request and `newer_release`; a second `POST` 23 hours later gives no new request and the same result; one 25 hours later makes a second request.
   - SV-08.7: the fake fails (`Status(403)`, `Status(429)`, `Unreachable`, `InvalidAnswer`): `POST` answers `failed` with the clock's time; `GET` afterwards makes no request; `check_if_due` within 23 hours makes none (one request in total); a new `POST` asks again.
   - SV-08.8: a signed-in user who is not the admin gets 403 `forbidden` from both routes and the fake counts 0; a signed-out request gets 401.
   - SV-08.5 (service side): a `dev` build answers `development_build` with 0 requests.
6. `scripts/ci/server-tests-on-both-databases.ts`: put `update_check_api` in the list that matches whether its tests open a database (as part 2 did for `update_check_source`).

## Steps

1. `git pull` on `feat/update-check`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-08.2, SV-08.3, SV-08.7 and SV-08.8 server tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
