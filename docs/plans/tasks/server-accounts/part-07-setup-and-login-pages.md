# Part 7: The setup and login pages (SV-03.2, SV-04.1)

## Goal

The app's `/setup` (name, email, password, and the setup token when the server asks for one) and `/login` (email, password, `next` followed only when it is a path on this server) pages in the server build, built from the app's existing form components, tested with Playwright on part 1's harness: setup creates the admin, signs them in and opens `/` (SV-03.2, D3); sign-in opens the page asked for and `next=https://example.com` and `next=//example.com` open `/` (SV-04.1); the page halves of SV-03.4 and SV-03.6. The CHANGELOG line, the pull request description and ready.

## Read first

1. This plan's README (Rules, Decisions, especially D3, D6, D10, D13, D15; Handoff).
2. `docs/plans/acceptance/07-platform.md`, SV-03.2, SV-03.4, SV-03.6 and SV-04.1 only; `docs/plans/11-ui-architecture.md`, the Routes table rows for `/login`, `/sign-up`, `/setup` and "Mode and capabilities" only.
3. `apps/web/src/routes/+layout.svelte`, `+layout.ts`, `+page.svelte`; `apps/web/src/lib/app-info.ts` (`isServerMode`); `apps/web/src/lib/features/diagrams/rename-diagram-dialog.svelte` (how the app builds a labelled field and its error text with the shared UI and design tokens).
4. `apps/web/tests/server/server-fixture.ts` and `server-build.spec.ts` (part 1's harness).
5. The server's answers this part calls, from `crates/dbtablesketch-server/src/features/auth/{routes.rs, dto.rs}` only: `GET /api/setup` (`token_required`), `POST /api/setup` (`name`, `email`, `password`, `setup_token`), `POST /api/auth/sign-in`, `GET /api/auth/session`; the error body shapes in `src/error.rs` (`invalid_fields` with `fields`, D6).

## Known facts

1. Routes `apps/web/src/routes/setup/+page.svelte` and `login/+page.svelte` (`11-ui-architecture.md`, Folder structure). In the static build they render the app's not-found page (`isServerMode` false), so static mode shows no server-only UI. The server already decides who reaches them (D15: `/setup` only while no user exists, `/login` always), so the pages do not redirect themselves except after success.
2. A small auth client `apps/web/src/lib/server-api/auth-client.ts` (`fetch` with `credentials: "same-origin"`, JSON bodies, typed answers and errors: `invalid_fields` with its `fields` map, `invalid_credentials`, `setup_token_invalid`, `too_many_sign_ins` with its `Retry-After`, `already_set_up`), with Vitest tests on a fake `fetch`. No `Origin` handling is needed: the browser sends the page's own origin (SV-04.13 passes).
3. `/setup`: a short heading and one form with name, email and password (and the setup token when `GET /api/setup` answers `token_required: true`, SV-03.6's page half), a submit button that shows it is working; field errors from 422 under each field, a 403 on the token field (D13), any other error as one message. On 201 the server has set the cookie (part 3): go to `/` with `goto` (D3). When `GET /api/setup` answers 409 (already set up), go to `/login`.
4. `/login`: email and password, the server's message for 401 ("Email or password is incorrect.", D10) and for 429 (with the wait from `Retry-After`), then go to `next` only when it is a path on this server: it starts with exactly one `/`, not `//` or `/\`, and parses as a same-origin URL; anything else (`https://example.com`, `//example.com`) goes to `/` (SV-04.1). Keep the rule in one function with Vitest tests.
5. Form fields: build them as the app's dialogs do (labels tied to inputs, the design tokens, the shared `Button`); if a text input component is missing from `@dbtablesketch/ui`, add shadcn-svelte's `input` and `label` there as the other shared components were added, recorded. Plain short copy; no other product named. The pages work at 320 px wide and with the keyboard alone (Enter submits; focus starts on the first field).
6. Playwright on part 1's harness (`apps/web/tests/server/`, one spec file per page, each test its own fresh server): `SV-03.2 the setup page creates the admin, signs them in and opens the start page` (fill, submit, land on `/`, then `GET /api/auth/session` from the page answers the admin); `SV-03.4 once set up, /setup leads to /login, or to / when signed in`; `SV-03.6 with a setup token the setup page asks for it and refuses a wrong one` (start the server with `DBTABLESKETCH_SETUP_TOKEN`: the fixture needs a way to pass extra settings, add it); `SV-04.1 /login opens the page asked for` (set up through the API first, sign out, open `/login?next=/d/some-id`, sign in, land on `/d/some-id`), and `next=https://example.com` and `next=//example.com` land on `/`. Passwords and tokens built at run time (D8).
7. `CHANGELOG.md` under `## [Unreleased]`: one line for self-hosters, only what works today, for example "The self-hosted server has a first-run setup page that creates the admin account, and a sign-in page with sessions that last 30 days." Check the PR description (`gh pr edit 729`) covers parts 1 to 7 with "Part of #265, #266" (never "Closes"), a plain bullet "Test plan", no em-dash characters; then `gh pr ready 729` once every check on the head commit passes.

## Code

Files: `apps/web/src/routes/setup/+page.svelte`, `apps/web/src/routes/login/+page.svelte`, `apps/web/src/lib/server-api/auth-client.ts` and its test, the `next` rule and its test, `packages/ui/...` only if fact 5 needs it, `apps/web/tests/server/server-fixture.ts` (extra settings), `apps/web/tests/server/setup-page.spec.ts`, `apps/web/tests/server/login-page.spec.ts`, `CHANGELOG.md`, this plan's README.

1. The auth client and the `next` rule with Vitest tests (facts 2, 4).
2. The two pages (facts 1, 3 to 5).
3. The Playwright specs (fact 6).
4. The CHANGELOG line, the pull request description and ready (fact 7).

## Steps

1. `git pull` on `feat/server-accounts`.
2. Follow the Code section; for Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; for the app: `bun run check` and `bunx --bun vitest run` in `apps/web`. No Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (31 check runs) and fix what this part broke.

## Done when

- When the SV-03.2, SV-04.1 (and the page halves of SV-03.4, SV-03.6) tests pass in CI and every check on the head commit passes.

## Review before ending

- No password, hash or token in a body, log or message; no em-dash characters; `cargo clean` ran if cargo ran.
- Tick this part in README Status and rewrite README Handoff (names, ports, settings and codes the next part builds on).
