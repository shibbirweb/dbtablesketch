# Part 5: Rate limit and logs (SV-04.11, SV-04.12, SV-04.6)

## Goal

The sign-in rate limit in memory in the auth service (5 failures for one email from one address, or 20 from one address, in 15 minutes: 429 with `Retry-After`, even with the right password, a success clears that email's count; fake clock), the client address from the connection or the first `X-Forwarded-For` address only with `DBTABLESKETCH_TRUST_PROXY=true` (SV-04.12), and a test that captures every response body and log line at `trace` during setup, sign-in and a failed sign-in and finds no password or hash (SV-04.6).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-04.6 (logs), SV-04.11, SV-04.12 only.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. D3's Sign-in rate limit row: in memory, keyed by client address and by email with client address, no crate. The connection's address needs `into_make_service_with_connect_info::<SocketAddr>()` in `serve` (SV-01's `lib.rs`) and a test path that sets `ConnectInfo`. `DBTABLESKETCH_TRUST_PROXY` is a new setting (SV-01.7). Bound the memory (old entries dropped after 15 minutes).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-04.6 (logs), SV-04.11, SV-04.12 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
