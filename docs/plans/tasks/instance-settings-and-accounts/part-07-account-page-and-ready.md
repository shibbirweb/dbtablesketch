# Part 7: the account page, and the pull request ready

## Goal

`/settings/account` shows and changes the name and email (the email with the current password), changes the password, and has Sign out and Sign out everywhere (after a confirmation), both ending on `/login`; the values hold after a reload. Then the `CHANGELOG.md` lines and the pull request ready.

## Read first

1. This plan's README (Rules, Decisions D5 to D8, Handoff: parts 3, 5 and 6).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, AC-01.5 to AC-01.8.
3. `apps/web/src/routes/settings/` (part 6: the layout, `account/+page.svelte`'s first version) and `apps/web/src/routes/sign-up/+page.svelte` (part 5: field errors, 429, the form pieces).
4. `apps/web/src/lib/server-api/auth-client.ts` and its test (the client to extend).
5. `crates/dbtablesketch-server/src/features/accounts/{dto.rs, handlers.rs}` (part 3: the request and answer shapes) and `src/features/auth/routes.rs` (`/auth/sign-out`, `/auth/sign-out-everywhere`).
6. `apps/web/tests/server/{settings-pages.spec.ts, sign-up-page.spec.ts, account-steps.ts}`.
7. `CHANGELOG.md` lines 1 to 20.

## Known facts

1. The account API (part 3, D8): `GET /api/account`; `PATCH /api/account` with any of `name`, `email`, `current_password` (200 the user; 422 `wrong_password` with `fields.current_password`; 422 `invalid_fields` with `fields.name` or `fields.email`; 409 `email_taken`; 429 `too_many_sign_ins` with `Retry-After`); `POST /api/account/password` with `current_password` and `new_password` (204; 422 `wrong_password`; 422 `invalid_fields` with `fields.new_password`; 429). Sign out: `POST /api/auth/sign-out`; everywhere: `POST /api/auth/sign-out-everywhere` (SV-04.9).
2. The page: a Profile section (name, email; changing the email shows a "Current password" field, which is required then, and the server's answers show under their fields), a Password section (current and new password; the session stays, other browsers are signed out, which the page says after the change), and a Session section with Sign out and Sign out everywhere (a confirmation dialog first: "Sign out on every device and browser?"); both end on `/login` (AC-01.8). After a reload the saved values show (AC-01.5).
3. Passwords in Playwright are built at run time (CodeQL), and a second browser context proves AC-01.6's "another browser's cookie answers 401" on the page level if useful (the API test already covers it).
4. The `CHANGELOG.md` lines under `### Added`, for users of a self-hosted server: the admin's instance settings (public sign-up, off by default; the update check mode, stored for the update check to come), sign-up while it is open with its link on the sign-in page, the account page (name, email, password, sign out everywhere), and the largest diagram a server takes (`DBTABLESKETCH_MAX_DIAGRAM_BYTES`, 64 MiB by default) with the editor's message above it. Only what works today (D10: nothing about the update check).
5. Part 6 (D9): the request code is `ServerApiRequester` (`server-api-request.ts`, `PATCH` allowed); the account calls go in a new `AccountClient` on it. The page reads the user from `useSettingsSession()` (`lib/features/settings/settings-session.svelte.ts`) and sets `session.user` after a save so the layout stays current.
6. D10: `/settings/instance` shows only Public sign-up until SV-08 builds the update check: remove the Update check radios and `messages.settingsPages.updateCheckHints` from the page (the API keeps `update_check`, SV-05.3 and SV-05.5 test it there), and adjust `settings-pages.spec.ts` to match. The CHANGELOG says nothing about the update check.
7. The pull request (#757) description: what SV-05 and AC-01 add, the criteria now tested (SV-05.1 to SV-05.8, AC-01.1 to AC-01.8), the decisions worth a reviewer's eye (D1 one task, D2 the settings store, D4 the size bound replacing server-storage's D8, D6 to D8), what is left to later tasks (the update check SV-08, the source link SV-09 in the public answer, AC-02 delete account), a test plan as plain bullets; then `gh pr ready 757`.

## Code

Files: `apps/web/src/routes/settings/account/+page.svelte`, `apps/web/src/routes/settings/instance/+page.svelte` and `apps/web/tests/server/settings-pages.spec.ts` (D10), `apps/web/src/lib/server-api/auth-client.ts` (or an account client) and its test, `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/server/account-page.spec.ts`, `CHANGELOG.md`, this plan's README.

1. The client calls (fact 1) with Vitest on a fake `fetch`.
2. The page (fact 2), from part 6's first version; the instance page and its test without the update check (fact 6).
3. `account-page.spec.ts` (titles start with the criterion): AC-01.5 (change the name, reload, see it; change the email with the right password, reload, see it; a wrong password shows the message under Current password and changes nothing; another account's email shows `email_taken`); AC-01.8 (Sign out ends on `/login` and `/settings/account` sends to `/login?next=`; Sign out everywhere after the confirmation ends on `/login` and a second context's session answers 401); axe on the page. Never run locally.
4. The `CHANGELOG.md` lines (fact 4); wait for every check on the head commit (32); the description (fact 7) with `gh pr edit 757 --body-file`; `gh pr ready 757`.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the AC-01.5 and AC-01.8 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
