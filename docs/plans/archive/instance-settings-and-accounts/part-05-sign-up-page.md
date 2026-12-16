# Part 5: the sign-up page

## Goal

`/sign-up` on the server build asks for a name, an email and a password and, while sign-up is open, creates the account, signs in and opens `/` (D5); while it is closed it says "Sign-up is closed on this instance. Ask its admin for an account."; `/login` links to it only while sign-up is open (from `GET /api/instance/public`); a signed-in visitor to `/login` or `/sign-up` is sent to `/`.

## Read first

1. This plan's README (Rules, Decisions D5, D7, Handoff: the sign-up API).
2. `docs/plans/acceptance/07-platform.md`, SV-05.6; `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-01.1 and AC-01.4.
3. `apps/web/src/routes/login/{+page.ts, +page.svelte}` (the whole sign-in page: the pattern to copy) and `apps/web/src/routes/setup/+page.svelte` lines 1 to 60 (a page with a name field).
4. `apps/web/src/lib/features/accounts/{account-form-field.svelte, account-page-frame.svelte, form-problem.svelte}`.
5. `apps/web/src/lib/server-api/auth-client.ts` (`AuthClient`: `setupStatus`, `setUp`, `signIn`; `AuthRequestError`; the messages it takes) and `auth-client.test.ts` lines 1 to 60.
6. `apps/web/src/lib/i18n/en.ts`, `accountPages` (lines 1261 on).
7. `apps/web/tests/server/{login-page.spec.ts, account-steps.ts, server-fixture.ts}`.

## Known facts

1. Checked 2026-12-16: the server serves `/login` and `/sign-up` to anyone (server-accounts D15: "the page may move on itself"), so a signed-in visitor is sent to `/` by the page: on mount it asks `GET /api/auth/session` (a new `AuthClient.currentUser()`, `null` on 401) and `goto("/", { replaceState: true })` when signed in (AC-01.4). Signed out, `/sign-up` opens without a session (SV-04.14 lets it through).
2. `GET /api/instance/public` answers `{"sign_up_open": bool}` with no session (part 2). `/login` shows a link "Create an account" to `/sign-up` only when it is `true`; `/sign-up` shows its form only when it is `true`, else the sentence "Sign-up is closed on this instance. Ask its admin for an account." and a link back to `/login` (SV-05.6). While the answer is loading neither shows; if it fails, the link stays hidden and `/sign-up` shows the closed sentence.
3. `POST /api/auth/sign-up` (part 2): 201 with the user and the session cookie; 403 `sign_up_closed` (the closed sentence: sign-up was closed after the page loaded); 422 `invalid_fields` with `name`, `email`, `password`; 409 `email_taken` (shown under the email field); 429 `too_many_sign_ins` with `Retry-After` (as `/login` shows it). After 201 the page opens `/` (D5).
4. The page's look follows `/login` and `/setup` (`AccountPageFrame`, `AccountFormField`, `FormProblem`), strings in `messages.accountPages`, axe clean (`login-page.spec.ts` has an axe check to copy).
5. A Playwright test turns sign-up on through the API as the admin (`PUT /api/instance/settings` with the admin's cookie from setup, `account-steps.ts`), then uses a second browser context for the visitor.

## Code

Files: new `apps/web/src/routes/sign-up/{+page.ts, +page.svelte}`, `apps/web/src/routes/login/+page.svelte` (the link and the signed-in redirect), `apps/web/src/lib/server-api/auth-client.ts` (`signUp`, `currentUser`, `publicInstance`) and `auth-client.test.ts`, `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/server/sign-up-page.spec.ts`, `account-steps.ts` if a step is shared, this plan's README.

1. `AuthClient.signUp({ name, email, password })`, `currentUser()` and `publicInstance()` with Vitest tests on a fake `fetch` (each answer and error code above).
2. `/sign-up` (facts 1 to 4) and the `/login` changes.
3. `sign-up-page.spec.ts` (titles start with the criterion): AC-01.1 (open: fill the form, land on `/`, `GET /api/auth/session` answers the new member); AC-01.4 (signed in, `/login` and `/sign-up` go to `/`; signed out, `/sign-up` opens); SV-05.6 (closed: `/login` has no "Create an account" link and `/sign-up` shows the closed sentence; opened by the admin: the link shows); 409 `email_taken` and 422 fields shown under their fields; axe on `/sign-up` open and closed. Never run locally.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-05.6 (page), AC-01.1 and AC-01.4 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
