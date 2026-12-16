# Part 1: the build channel and the offer rules

## Goal

The server knows its channel from its build (`stable`, `beta`, `dev`, D2) and a pure function decides what a check offers: a stable install only the newest stable release newer than it, a beta install the newest beta or stable release newer than it, drafts never, a development build never asks ("Update check works on release builds"), and the newest version nothing ("You are on the latest version") (SV-08.5).

## Read first

1. This plan's README (Rules, Decisions D1 and D2).
2. `docs/plans/acceptance/07-platform.md`, SV-08.5 (the unit test cases it lists).
3. `crates/dbtablesketch-server/src/features/mod.rs` and `features/instance/mod.rs` (how a feature folder is laid out and exported); `features/health/handlers.rs` (`SERVER_VERSION` from `CARGO_PKG_VERSION`).
4. `crates/dbtablesketch-server/Cargo.toml` (the dependencies, to see whether a version parser is already there) and `scripts/ci/crate-licenses.ts`.
5. `Dockerfile` (the `APP_CHANNEL` build argument and the cargo build step) and `scripts/version.ts` (the repository's version format: `x.y.z` and `x.y.z-beta.N`).

## Known facts

1. Checked 2026-12-16: the server reads its version from `CARGO_PKG_VERSION` and has no idea of its channel; the app build has `PUBLIC_APP_CHANNEL` (`dev`, `edge`, `beta`, `stable`) and the `Dockerfile` takes `ARG APP_CHANNEL=dev`.
2. Release versions are `x.y.z` (stable) and `x.y.z-beta.N` (beta); GitHub release tags are `v<version>` (check `scripts/release/` for the exact tag form and record it).
3. Ordering: semantic versioning, where `0.3.0-beta.2 < 0.3.0` and `beta.2 < beta.10` (numeric). A tag that does not parse as one of the two forms is ignored, never an error.
4. A release in the API has `tag_name`, `name`, `draft`, `prerelease`, `published_at`, `body`, `html_url`; the offer rules take a small domain type, not the JSON (part 2 maps it).

## Code

Files: new `crates/dbtablesketch-server/src/features/update_check/{mod.rs, offer.rs, build.rs}`, `src/features/mod.rs`, `Dockerfile` (the build step), `crates/dbtablesketch-server/Cargo.toml` only if a parser crate is chosen (prefer none: two forms are easy to parse by hand, recorded), this README.

1. `build.rs` (the module, not a cargo build script): `pub enum BuildChannel { Stable, Beta, Dev }` from `option_env!("DBTABLESKETCH_CHANNEL")` (`stable`, `beta`; anything else, `edge` and unset are `Dev`), `pub fn running_build() -> RunningBuild { version: ReleaseVersion or None, channel }` with `CARGO_PKG_VERSION`. A `RunningBuild` is also constructible in tests.
2. `offer.rs`:
   ```
   pub struct ReleaseVersion { major, minor, patch, beta: Option<u64> }   // Ord as fact 3
   impl FromStr (accepts "1.2.3", "1.2.3-beta.4", and a leading "v")
   pub struct PublishedRelease { version_tag: String, is_draft: bool, published_at: OffsetDateTime, notes: String, url: String }
   pub enum UpdateOffer { NewerRelease(OfferedRelease), Latest, DevelopmentBuild }
   pub fn offer_for(build: &RunningBuild, releases: &[PublishedRelease]) -> UpdateOffer
     Dev → DevelopmentBuild (callers never ask GitHub for it)
     skip drafts and tags that do not parse; Stable → only beta == None; Beta → both
     newest candidate > running version → NewerRelease, else Latest
   pub fn should_ask_github(build: &RunningBuild) -> bool   // false for Dev
   ```
   The two messages ("Update check works on release builds", "You are on the latest version") are the page's (part 5), not the server's; the server answers the kind.
3. Tests in `offer.rs` (`// AC: SV-08.5` above each): the four cases the criterion lists, a draft newer than everything is never offered, a stable install with only a newer beta gets `Latest`, `beta.2 < beta.10`, an unparsable tag is ignored, a `Dev` build gets `DevelopmentBuild` and `should_ask_github` false.
4. `Dockerfile`: the cargo build step sets `DBTABLESKETCH_CHANNEL="$APP_CHANNEL"` (D2), so a pull request's image is `dev` and part 5's release image is `beta` or `stable`. `docker-image-checks.ts` needs no change.

## Steps

1. `git pull` on `feat/update-check`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-08.5 unit tests pass in CI on Linux, macOS and Windows and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
