# Part 5: Rate limit and logs (SV-04.11, SV-04.12, SV-04.6)

## Goal

The sign-in rate limit in memory in the auth service (5 failures for one email from one address, or 20 from one address, in 15 minutes: 429 with `Retry-After`, even with the right password, a success clears that email's count; fake clock), the client address from the connection or the first `X-Forwarded-For` address only with `DBTABLESKETCH_TRUST_PROXY=true` (SV-04.12), and a test that captures every response body and log line at `trace` during setup, sign-in and a failed sign-in and finds no password or hash (SV-04.6).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 4 left).
2. `docs/plans/acceptance/07-platform.md`, SV-04.6, SV-04.11 and SV-04.12 only; `docs/plans/04-decisions.md`, D3's row Sign-in rate limit only.
3. `crates/dbtablesketch-server/src/`: `lib.rs` (`serve`, `run`), `features/auth/{session_service.rs, handlers.rs, routes.rs}`, `state.rs`, `config.rs`, `logging.rs`.
4. `crates/dbtablesketch-server/tests/sessions.rs` (`TestServer`) and `tests/router.rs` (how logs are captured with `CapturedLogs`).

## Known facts

1. D3's row: the limit lives in memory in the auth service, keyed by client address and by email with client address, no crate. A `SignInLimiter` (`features/auth/sign_in_limit.rs`) behind a `Mutex`, times from `Clock`: 5 failed sign-ins for one email (normalized as sign-in matches it: trimmed, case folded) from one address within 15 minutes, or 20 from one address, lock sign-in from that address for that email (or for every email, for the 20 rule) until 15 minutes after the first counted failure; a locked attempt answers 429 `too_many_sign_ins` with `Retry-After` (whole seconds left, at least 1) before the password is checked, even when it is right; a success clears that email's count for that address (not the address's total). Drop entries older than 15 minutes as it goes, so memory stays bounded. Setup is not limited (one-time, token-guarded).
2. SV-04.12, the client address: the connection's address (`ConnectInfo<SocketAddr>`, which needs `serve` to use `into_make_service_with_connect_info::<SocketAddr>()`; router tests insert `ConnectInfo` as a request extension), or the first `X-Forwarded-For` address only when `DBTABLESKETCH_TRUST_PROXY=true` (`--trust-proxy`, key `trust_proxy`, default `false`; a new setting with SV-01.7's three places). A malformed header with trust on falls back to the connection's address. A `ClientAddress` extractor keeps the rule in one place.
3. SV-04.6, secrets out of logs and bodies: a test runs setup, a sign-in and a failed sign-in through the router with a `trace` level subscriber capturing every line (`CapturedLogs`), keeps every response body, and checks that neither the password, nor its argon2id hash (read from the `users` row), nor the session token (from the cookie) appears anywhere; the setup token too when one is set. Fix any place that leaks (for example a `Debug` derive on an input struct holding the password: give it a hand-written `Debug` that redacts).
4. From part 4 (Handoff): every API test sets the instance up first or meets 409 `setup_required`; sign-in passes the cross-origin check first, so router tests send no `Origin` (or a matching one with `Host`); part 4's `tests/guards.rs` `TestServer` is the pattern to copy; the setup token is already a `SecretSetting` hidden in `Debug`.
5. Tests (`tests/sign_in_limit.rs`, `// AC:` above each, on a `FixedClock`): `SV-04.11` (five wrong passwords for one email then the right one: 429 with `Retry-After`; after 15 minutes the right one works; twenty failures over different emails from one address lock that address; another address is not locked; a success clears that email's count), `SV-04.12` (without trust, two requests with different `X-Forwarded-For` values from one connection address share one count; with trust they count apart; with trust and no header the connection's address counts), `SV-04.6` (fact 3).

## Code

Files: `crates/dbtablesketch-server/src/features/auth/{sign_in_limit.rs, client_address.rs, session_service.rs or handlers.rs, mod.rs}`, `src/lib.rs` (`serve` with connect info), `src/config.rs`, `config.example.toml`, `src/state.rs`, `src/error.rs` (`too_many_sign_ins`), the input types that hold secrets, `tests/common/mod.rs`, `tests/sign_in_limit.rs`, `tests/secrets.rs`, older tests that build `Settings`, this plan's README.

1. The limiter and its use in sign-in (fact 1).
2. The client address and the setting (fact 2).
3. The secrets test and any fixes (fact 3).
4. The tests (facts 4 and 5).

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-04.6 (logs), SV-04.11, SV-04.12 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
