# Part 3: the check service and its API

## Goal

`UpdateCheckService` with the mode from the instance settings, the running build (part 1), the `ReleaseSource` (part 2) and the `Clock`: `check_now` for `POST /api/instance/update-check` (one request, the result cached 24 hours, a failure remembered with its time so no request until the next click or daily check) and the last result for `GET /api/instance/update-check`; `off` and a development build never ask; both routes answer 403 `forbidden` to anyone but the admin (SV-08.2 server half, SV-08.3, SV-08.7, SV-08.8).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-08.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The instance settings service already has `require_admin` (`features/instance/service.rs`) and the `update_check` mode (`settings.rs`, `UpdateCheckMode`); the state lives in memory (D4).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/update-check`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-08.2, SV-08.3, SV-08.7 and SV-08.8 server tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
