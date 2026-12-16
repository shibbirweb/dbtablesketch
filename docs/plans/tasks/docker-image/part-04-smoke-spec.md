# Part 4: the smoke spec against the image

## Goal

A Playwright smoke spec run by `docker.yml` against the image started with `docker run -p 8080:8080 -v <volume>:/data` and no other setting: it sets up the admin, signs in, creates a diagram, adds a table, imports a SQL file, reloads and finds both (SV-02.6). As the last part (D13) it also writes the pull request description (what the task adds, the test plan as plain bullets) and runs `gh pr ready 765`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-02.6; `apps/web/playwright.server.config.ts` and `apps/web/tests/server/{server-fixture.ts, account-steps.ts, diagram-steps.ts}` (the server specs, which start their own binary).
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Creating a diagram on the server build goes through the start page's New diagram, which saves through `ServerStorage` with `POST` (server-storage); check it before relying on it, and record what the spec uses.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.6 tests pass in CI, every check on the head commit passes and pull request #765 is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
