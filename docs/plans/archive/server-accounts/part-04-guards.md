# Part 4: Guards (SV-03.1, SV-03.4, SV-03.6, SV-04.13, SV-04.14)

## Goal

While no user exists every `/api/` request but `/api/health` and `/api/setup` answers 409 `setup_required` (SV-03.1's API half; its page half is SV-01's redirect); once a user exists `POST /api/setup` answers 409 `already_set_up` and `GET /setup` redirects to `/login` or `/` when signed in (SV-03.4); `DBTABLESKETCH_SETUP_TOKEN` with 403 `setup_token_invalid` and the startup warning while no user exists and no token is set (SV-03.6, API and log); signed-out `/api/` requests 401 and page paths but `/login`, `/sign-up` and `/setup` redirect to `/login?next=<path>` (SV-04.14); the cross-origin check on unsafe methods (SV-04.13).

## Read first

1. This plan's README (Rules, Decisions D1 to D11, Handoff: part 3's services, extractor, `TestServer`).
2. `docs/plans/acceptance/07-platform.md`, SV-03.1, SV-03.4, SV-03.6, SV-04.13 and SV-04.14 only.
3. `crates/dbtablesketch-server/src/`: `routes.rs` (`app_routes`, `api_routes`, `serve_page`), `features/auth/{routes.rs, handlers.rs, dto.rs, setup_service.rs, session_service.rs, current_user.rs, cookie.rs}`, `state.rs`, `config.rs`, `lib.rs` (`run`, where the startup line is written), `error.rs`.
4. `crates/dbtablesketch-server/tests/sessions.rs` (`TestServer`) and `tests/first_run.rs`.

## Known facts

1. The server e2e job is already a required check (the adviser synced it after part 1); nothing to do for it.
2. SV-03.1 (API half): while no user exists, every `/api/` request except `/api/health` and `/api/setup` answers 409 `setup_required` ("Set up this server first."), as a layer on `api_routes()` asking `SetupState::has_any_user()` (a cached `true` once seen is fine, since setup cannot be undone; record it). The page half is SV-01's 303 in `serve_page`.
3. SV-03.4: once a user exists, `POST /api/setup` answers 409 `already_set_up` (part 2 has it; keep a test) and `GET /setup` redirects (303) to `/login`, or to `/` when the visitor has a valid session (`session_token_from_headers` plus `SessionService::authenticate`, part 3's Handoff).
4. SV-03.6: `DBTABLESKETCH_SETUP_TOKEN` (`--setup-token`, key `setup_token`, no default; a new setting with SV-01.7's three places). When set, `POST /api/setup` takes `setup_token` in its body and answers 403 `setup_token_invalid` and creates no user unless it matches (compare in constant time: equal SHA-256 digests compared byte by byte without early exit, or a crate such as `subtle`, exact, recorded). When not set, setup needs no token and the startup (`lib.rs` `run`, after the `listening` line) logs a `warn` while no user exists: "No setup token is set: anyone who can reach this server can set it up." Add `GET /api/setup` answering `{"token_required": bool}` while no user exists (409 `already_set_up` after), so part 7's page knows whether to ask; record it. The token never appears in a log or body.
5. SV-04.14: every API route that needs a user takes `CurrentUser` (401 `unauthenticated`); today that is `GET /api/auth/session` and `POST /api/auth/sign-out-everywhere`, and the test lists them so new routes join the list. Page paths: a signed-out visitor on any page path except `/login`, `/sign-up` and `/setup` gets 303 to `/login?next=<path>` (the path with its query string, percent-encoded as a query value); the setup redirect comes first (no user: `/setup`), files under `/_app/` and other existing files are never redirected, and a signed-in visitor gets `index.html`.
6. SV-04.13: a layer on `/api/` for `POST`, `PUT`, `PATCH` and `DELETE`: when `Origin` is present and is not the instance's origin (`AppState::public_url`'s scheme, host and port when set, D11; else the request's `Host` compared with the `Origin`'s host and port), or when `Origin` is absent and `Sec-Fetch-Site` is `cross-site`, answer 403 `cross_origin` ("This request came from another site.") before the handler runs, so nothing changes. `GET` and `HEAD` pass. It runs outside the setup guard, so a cross-origin setup is refused too.
7. Tests (`tests/guards.rs`, `// AC:` above each, on part 3's `TestServer` pattern): `SV-03.1` (no user: `/api/auth/session`, `/api/auth/sign-in`, `/api/missing` answer 409 `setup_required`; `/api/health` 200 and `/api/setup` works), `SV-03.4` (after setup: `POST /api/setup` 409 and still one user; `GET /setup` 303 to `/login` signed out and to `/` signed in), `SV-03.6` (with a token: none or a wrong one 403 and no user, the right one 201; `GET /api/setup` says `token_required`; without a token the warning line is in the captured startup log, and with one it is not), `SV-04.13` (a foreign `Origin` on sign-in, setup and sign-out 403 and nothing changed; the instance origin passes, with and without a public URL; no `Origin` with `Sec-Fetch-Site: cross-site` 403, with `same-origin` passes), `SV-04.14` (the API list answers 401 without a session; `/`, `/d/some-id?x=1` redirect to `/login?next=%2Fd%2Fsome-id%3Fx%3D1`; `/login`, `/sign-up`, `/setup` and `/_app/` files are not redirected; signed in, `/` serves `index.html`).

## Code

Files: `crates/dbtablesketch-server/Cargo.toml` (only if a crate is added), `src/routes.rs`, `src/features/auth/{guards.rs, routes.rs, handlers.rs, dto.rs, setup_service.rs}`, `src/config.rs`, `config.example.toml`, `src/state.rs`, `src/lib.rs`, `src/error.rs`, `tests/common/mod.rs`, `tests/guards.rs`, the older tests whose expectations the guards change (`tests/first_run.rs`, `tests/app.rs`, `tests/router.rs`, `tests/setup.rs`, `tests/sessions.rs`, `tests/binary.rs`), `apps/web/tests/server/server-build.spec.ts` if a smoke test's expectation changes, `Cargo.lock`, this plan's README.

1. The setup guard and `GET /api/setup` (facts 2 to 4), the setup token setting and the startup warning.
2. The sign-in redirects (fact 5) in `serve_page`.
3. The cross-origin layer (fact 6).
4. The tests (fact 7); update the older tests that now meet a guard (for example a page test that expected `index.html` with a user but no session now gets the sign-in redirect: give it a session).

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-03.1, SV-03.4, SV-03.6, SV-04.13, SV-04.14 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
