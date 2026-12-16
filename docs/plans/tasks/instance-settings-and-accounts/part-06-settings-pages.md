# Part 6: the settings pages

## Goal

The server build's settings layout (`/settings/...`) with its navigation (Account for everyone, Instance only for the admin) and `/settings/instance`: the admin sees and saves `sign_up_open` and `update_check`; a member opening it is sent to `/settings/account` (a first version of that page showing the name and email, which part 7 completes).

## Read first

1. This plan's README (Rules, Decisions D2, D5, D6, Handoff: part 5's pages and `AuthClient`).
2. `docs/plans/acceptance/07-platform.md`, SV-05.1 and SV-05.5; `docs/plans/acceptance/07-platform.md`, SV-08.1 (only: the admin picks `off`, `manual` or `daily`); `docs/plans/11-ui-architecture.md` lines 75 to 82 (the routes table).
3. `apps/web/src/routes/sign-up/+page.svelte` and `routes/login/+page.ts` (part 5's page and the server-only load).
4. `apps/web/src/lib/server-api/auth-client.ts` (`currentUser`, the error class, how a client is built with messages) and `apps/web/src/lib/features/accounts/` (the form pieces).
5. `crates/dbtablesketch-server/src/features/instance/{dto.rs, handlers.rs}` (the settings answer: every key with its value; 422 `invalid_fields` with `fields.<key>`, D6; 403 `forbidden` for a member).
6. `apps/web/tests/server/{sign-up-page.spec.ts, account-steps.ts}` (an admin and a member on one server).

## Known facts

1. Checked 2026-12-16: no `/settings` route exists in the app. The server sends a signed-out visitor to any page but `/login`, `/sign-up` and `/setup` to `/login?next=` (server-accounts D15), so the settings pages only meet signed-in users; they read the user and role from `GET /api/auth/session` (`currentUser()`).
2. The layout `routes/settings/+layout.svelte` (server build only, `loadServerOnlyPage` in its `+layout.ts`): a heading, the navigation (Account for everyone; Instance only when the role is `admin`), and the page. `/settings` itself goes to `/settings/account`.
3. `/settings/instance`: a member is sent to `/settings/account` (`goto(..., { replaceState: true })`, SV-05.1) before anything shows; the admin sees "Public sign-up" (a switch: `sign_up_open`) and "Update check" (`off`, `manual`, `daily`, with a line each saying what it does; SV-08 builds the check itself, so the page only stores the mode) and Save, which sends `PUT /api/instance/settings` with the changed keys and shows the saved values (and the server's field errors under their fields, D6). After a reload the saved values show (SV-05.1).
4. `/settings/account` in this part: a first version showing the user's name and email (read-only), which part 7 turns into the full page; it must not claim features it does not have yet.
5. A client for the instance settings: `InstanceSettingsClient` (or methods on `AuthClient`, recorded) with `readSettings()` and `saveSettings(changes)`, Vitest on a fake `fetch`.
6. A way to reach the settings: the editor's top bar or File menu in the server build gets "Settings" (or the account menu, if one exists), recorded; keep the static build unchanged.

## Code

Files: new `apps/web/src/routes/settings/{+layout.ts, +layout.svelte, +page.ts, instance/+page.svelte, account/+page.svelte}`, `apps/web/src/lib/server-api/` (the settings client and its test), `apps/web/src/lib/i18n/en.ts`, the editor's menu or top bar for fact 6, new `apps/web/tests/server/settings-pages.spec.ts`, this plan's README.

1. The client (fact 5) and its tests.
2. The layout, the redirect from `/settings`, `/settings/instance` and the first `/settings/account` (facts 2 to 4); the way in (fact 6).
3. `settings-pages.spec.ts` (titles start with the criterion): SV-05.1 (the admin sees Instance in the navigation, changes both settings, saves, reloads and sees them; a member, made through sign-up after the admin opens it, sees no Instance link and is sent from `/settings/instance` to `/settings/account`); SV-05.5 (a new instance's page shows sign-up off; the admin turns it on and `GET /api/instance/public` answers `true`); axe on both pages. Never run locally.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-05.1 and SV-05.5 (page) tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
