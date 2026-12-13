# Part 3: Sessions (SV-04.2 to SV-04.5, SV-04.7 to SV-04.9)

## Goal

The `sessions` table, the 32-byte token and its SHA-256 hash, the `dbtablesketch_session` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/`, 30 days, `Secure` only when `DBTABLESKETCH_PUBLIC_URL` is https), `POST /api/auth/sign-in`, `GET /api/auth/session`, `POST /api/auth/sign-out` and `sign-out-everywhere`, renewal and expiry on a fake clock, sessions surviving a restart, and `POST /api/setup` signing the admin in.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-04.2, SV-04.3, SV-04.4, SV-04.5, SV-04.7, SV-04.8, SV-04.9 only.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. D3's Sessions row: the token from the OS (`getrandom` or `rand`'s OS source, exact version), the table holds its SHA-256 hash, the user, created, last used and expiry times. A session extractor (`CurrentUser` from the cookie, 401 `unauthenticated` when missing, unknown or expired, deleting an expired row) that part 4's guards reuse. SV-04.3: a wrong password and an unknown email answer the same bytes, and an unknown email still runs one verification (verify against a fixed dummy hash). `DBTABLESKETCH_PUBLIC_URL` is a new setting (SV-01.7).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-04.2, SV-04.3, SV-04.4, SV-04.5, SV-04.7, SV-04.8, SV-04.9 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
