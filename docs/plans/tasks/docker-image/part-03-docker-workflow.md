# Part 3: the Docker workflow

## Goal

`.github/workflows/docker.yml` on pull requests, pushes to `develop` and releases (the release job is part 5's): build the `linux/amd64` image, never log in or push; check `Config.User` is numeric and not 0, the labels, `VOLUME` and `EXPOSE`; start it with a fresh named volume and no other setting and see `healthy` within 30 seconds; set up the admin through the API, store a diagram, stop, start a new container on the same volume and find the session and the diagram still there; a Bun workflow test that only the release job logs in and pushes. The new jobs follow `ci.yml`'s rules (a `changes` gate or always-run no-op, a `passed` job, `workflow-gates.ts`).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-02.1, SV-02.3 to SV-02.5, SV-02.8; `.github/workflows/ci.yml` (the `changes` job, `passed`, pinned actions), `scripts/ci/workflow-gates.ts` and its test, `scripts/ci/website-workflow.test.ts` (a workflow test to copy).
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. D4: the workflow's job names become required checks after this pull request's checks pass; name them in Handoff.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.1, SV-02.3, SV-02.4, SV-02.5 and SV-02.8 (workflow) tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
