# Part 2: the GitHub release source

## Goal

The `ReleaseSource` port (`fetch_releases() -> Result<Vec<PublishedRelease>, ReleaseSourceProblem>`), its GitHub adapter in `infrastructure/github_releases.rs` (one unauthenticated `GET https://api.github.com/repos/shibbirweb/dbtablesketch/releases` with `User-Agent: dbtablesketch/<version>`, `Accept: application/vnd.github+json`, a 10 second timeout, HTTPS with the system's or bundled CA roots), and a recording fake for tests; a network error, 403, 429, another status or invalid JSON is one `ReleaseSourceProblem` (SV-08.3 request half, SV-08.7).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-08.
3. `crates/dbtablesketch-server/src/features/update_check/{mod.rs, offer.rs, build.rs}` (part 1: `PublishedRelease`, `RunningBuild`, `ReleaseVersion`'s `Display`).
4. `crates/dbtablesketch-server/src/features/auth/clock.rs` and `src/infrastructure/{mod.rs, system_clock.rs}` (how a port and its adapter are laid out); `src/state.rs` (`AppState`, ports as `Arc<dyn Trait>`).
5. `crates/dbtablesketch-server/Cargo.toml`, `scripts/ci/crate-licenses.ts` and `scripts/ci/licenses.ts` (the allow list).

## Known facts

1. The server has no HTTP client crate yet (checked 2026-12-16; `dbtablesketch healthcheck` speaks plain HTTP over `tokio::net::TcpStream`, docker-image D5). This part chooses one for HTTPS, pinned, with only the features needed, AGPL-compatible licenses through the whole tree (`crate-licenses.ts`) and a TLS provider whose license passes; it records the choice and the CA roots (the runtime image is distroless cc, which has `/etc/ssl/certs`) as a Decision.
2. The allow list (`scripts/ci/licenses.ts`, checked 2026-12-16) has MIT, Apache-2.0, ISC, BSD, MPL-2.0, Unicode-3.0, Zlib and the like, but not `OpenSSL` and not `CDLA-Permissive-2.0`. So the TLS provider is `ring` (Apache-2.0 AND ISC), not `aws-lc-rs` (its license expression has OpenSSL), and the CA roots are the system's through `rustls-native-certs` (distroless cc has `/etc/ssl/certs`; macOS and Windows use their stores), not `webpki-roots` (CDLA). Check each with `cargo metadata` and `crate-licenses.ts`; if a crate's expression uses `AND` and the script cannot read it, fix the script's parsing (with a test), never widen the list.
3. Candidates: `reqwest` with `default-features = false` and only the rustls features that pick ring and native roots (check the pinned version's feature names), or `hyper-util` plus `hyper-rustls` on the `hyper` that `axum` already brings. Pick the one with fewer new crates in `Cargo.lock`, and record the count and the choice as a Decision.
4. GitHub's answer for `GET /repos/{owner}/{repo}/releases` is a JSON array (newest first, 30 per page by default; one page is enough, since only the newest of each channel matters): each release has `tag_name`, `draft`, `prerelease`, `published_at` (RFC 3339, `null` for a draft), `body` (Markdown or `null`), `html_url`. Part 1's Handoff names the mapping into `PublishedRelease`.
5. The adapter takes its base URL as a constructor argument (`https://api.github.com` in `main`), so a test points it at a local `tokio` listener over plain HTTP. This is code, not a setting (D3): no environment variable or flag changes it.

## Code

1. `features/update_check/source.rs` (the port):
   ```
   pub enum ReleaseSourceProblem { Unreachable, TimedOut, Status(u16), InvalidAnswer }   // Display for logs
   #[async_trait or the project's existing async trait style]
   pub trait ReleaseSource: Send + Sync {
       async fn fetch_releases(&self) -> Result<Vec<PublishedRelease>, ReleaseSourceProblem>;
   }
   pub const RELEASES_PATH: &str = "/repos/shibbirweb/dbtablesketch/releases";
   pub const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
   pub fn user_agent(build: &RunningBuild) -> String   // "dbtablesketch/<CARGO_PKG_VERSION>"
   ```
   Follow how the other ports declare async methods (look at `DiagramRepository` or `UserRepository`).
2. `infrastructure/github_releases.rs`: `GithubReleases::new(base_url: String, user_agent: String)`; `fetch_releases` sends one `GET {base_url}{RELEASES_PATH}` with `User-Agent`, `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28`, no `Authorization`, inside `REQUEST_TIMEOUT`; 200 with a JSON array parses into `PublishedRelease` (a release missing `tag_name` or `html_url` is skipped; a draft's null `published_at` is fine, drafts are skipped by the offer rules anyway, so map it to the epoch or skip drafts here, recorded); any other status is `Status(code)` (403 and 429 included), a connection error `Unreachable`, the timeout `TimedOut`, a body that is not a release array `InvalidAnswer`. Never retries.
3. A recording fake in a test helper module (`features/update_check/test_support.rs` behind `#[cfg(test)]`, or `tests/common/` if part 3's integration tests need it there; recorded): `RecordingReleaseSource` holding the answers to give in order and the count of requests.
4. Tests (`// AC: SV-08.3` or `// AC: SV-08.7` above each), against a local `tokio::net::TcpListener` that reads the request and answers a canned HTTP response:
   - SV-08.3: one `GET` to `/repos/shibbirweb/dbtablesketch/releases`, `User-Agent: dbtablesketch/<version>`, no `Authorization` header; a release list maps to `PublishedRelease` values (tag, draft, date, null body as empty notes, url).
   - SV-08.3: a listener that never answers gives `TimedOut` (use a short timeout through a test-only constructor argument or `tokio::time::pause`, never a real 10 second wait; recorded).
   - SV-08.7: 403, 429 and 500 give `Status`, a closed port gives `Unreachable`, `not json` and `{}` give `InvalidAnswer`; each test counts exactly one request.
5. Wiring: not yet in `AppState` (part 3 adds the service that owns it); `main` builds nothing new in this part.

## Steps

1. `git pull` on `feat/update-check`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-08.3 and SV-08.7 adapter tests pass in CI (against a local test listener, never GitHub) and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
