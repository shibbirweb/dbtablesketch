# Part 4: Guards (SV-03.1, SV-03.4, SV-03.6, SV-04.13, SV-04.14)

## Goal

While no user exists every `/api/` request but `/api/health` and `/api/setup` answers 409 `setup_required` (SV-03.1's API half; its page half is SV-01's redirect); once a user exists `POST /api/setup` answers 409 `already_set_up` and `GET /setup` redirects to `/login` or `/` when signed in (SV-03.4); `DBTABLESKETCH_SETUP_TOKEN` with 403 `setup_token_invalid` and the startup warning while no user exists and no token is set (SV-03.6, API and log); signed-out `/api/` requests 401 and page paths but `/login`, `/sign-up` and `/setup` redirect to `/login?next=<path>` (SV-04.14); the cross-origin check on unsafe methods (SV-04.13).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-03.1, SV-03.4, SV-03.6, SV-04.13, SV-04.14 only.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Guards are middleware or extractors around `api_routes()` and `serve_page`, with their rules in services (no HTTP in services). The setup redirect (SV-01's 303 to `/setup`) comes before the sign-in redirect. The origin is `DBTABLESKETCH_PUBLIC_URL`'s origin, else the request's `Host`; a request with no `Origin` passes unless `Sec-Fetch-Site: cross-site`. `DBTABLESKETCH_SETUP_TOKEN` is a new setting (SV-01.7), compared in constant time. The setup page's token field is part 7's.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts.

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-03.1, SV-03.4, SV-03.6, SV-04.13, SV-04.14 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
