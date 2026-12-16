# Part 4: the daily check

## Goal

A background task started with the server: in `daily` mode it checks soon after start and then at most once every 24 hours through the service of part 3, never twice in 24 hours after a failure, and stops asking when the mode changes to `off`; driven by the fake clock in tests (SV-08.4).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-08.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The server shuts down gracefully (SV-01); the task must stop with it. Tests never sleep in real time: the task waits through a port the fake clock can advance (recorded as a Decision).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/update-check`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-08.4 tests pass in CI (three days on the fake clock give 3 requests; `off` gives none) and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
