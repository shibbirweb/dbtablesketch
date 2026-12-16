# Part 5: the release images

## Goal

The release job in `docker.yml` (D1: a published release, or by hand with `dry_run`): the tags worked out by one script (`scripts/release/docker-tags.ts` or beside the release scripts) with tests for a beta and a stable version (beta: `beta`, `X.Y.Z-beta.N`; stable: `latest`, `X`, `X.Y`, `X.Y.Z`); `linux/amd64` and `linux/arm64` built on their own runners (the arm64 one on an arm64 runner) and each health-checked, then one manifest; `dbtablesketch --version` in the image printing the tag's version; the registry login and push only when not a dry run. The adviser runs the dry run once on this branch.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-02.2 and SV-02.7; `docs/plans/08-releases.md` (Workflows, What each channel publishes); `scripts/release/` (how the version is read) and `.github/workflows/beta-publish.yml` (how a release is published).
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. GitHub offers `ubuntu-24.04-arm` runners for public repositories (verify on the day and record the source).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.2 and SV-02.7 tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
