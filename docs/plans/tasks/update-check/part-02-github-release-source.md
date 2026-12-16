# Part 2: the GitHub release source

## Goal

The `ReleaseSource` port (`fetch_releases() -> Result<Vec<PublishedRelease>, ReleaseSourceProblem>`), its GitHub adapter in `infrastructure/github_releases.rs` (one unauthenticated `GET https://api.github.com/repos/shibbirweb/dbtablesketch/releases` with `User-Agent: dbtablesketch/<version>`, `Accept: application/vnd.github+json`, a 10 second timeout, HTTPS with the system's or bundled CA roots), and a recording fake for tests; a network error, 403, 429, another status or invalid JSON is one `ReleaseSourceProblem` (SV-08.3 request half, SV-08.7).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-08.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The server has no HTTP client crate yet (checked 2026-12-16; `dbtablesketch healthcheck` speaks plain HTTP over `tokio::net::TcpStream`, docker-image D5). This part chooses one for HTTPS, pinned, with only the features needed, AGPL-compatible licenses through the whole tree (`crate-licenses.ts`) and a TLS provider whose license passes; it records the choice and the CA roots (the runtime image is distroless cc, which has `/etc/ssl/certs`) as a Decision.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/update-check`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-08.3 and SV-08.7 adapter tests pass in CI (against a local test listener, never GitHub) and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
