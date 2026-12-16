# instance-settings-and-accounts Instance settings, sign-up and the account page (#267 SV-05, #230 AC-01)

SV-05 and AC-01 as one task (D1): the admin's instance settings (`sign_up_open`, `update_check`) stored in the app database with their API and `/settings/instance`; the public answer the signed-out pages read; the diagram size bound `DBTABLESKETCH_MAX_DIAGRAM_BYTES`; sign-up while it is open; and `/settings/account` (name, email, password, sign out). It covers SV-05.1 to SV-05.8 in `docs/plans/acceptance/07-platform.md` and AC-01.1 to AC-01.8 in `docs/plans/acceptance/02-diagrams-and-storage.md`.

The server so far: `docs/plans/archive/server-accounts/` (SV-03, SV-04: setup, sessions, `CurrentUser`, guards, the sign-in limit, the `/setup` and `/login` pages and their Playwright harness; its D6 field errors, D15 page redirects, D16 the sign-in limit, D20 server-only pages), `docs/plans/archive/server-postgres/` (both databases, `test_database`) and `docs/plans/archive/server-storage/` (diagrams; its D8 body limit, which part 4 replaces).

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue instance-settings-and-accounts part N from docs/plans/tasks/instance-settings-and-accounts/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/instance-settings-and-accounts` (the only feature worktree) | 2026-12-16 |
| Branch | `feat/instance-settings-and-accounts` from `origin/develop` at `189cf46`; each part pulls it first | 2026-12-16 |
| Commits | `<type>:[#267] summary` (AC-01's parts may name `#230`) | 2026-12-16 |
| Pull request | #757 (draft; part 7 marks it ready) | 2026-12-16 |
| CI | every part | 2026-12-16 |
| Issues | #267 (SV-05) and #230 (AC-01); part sub-issues #750 to #756 under #267 (label `part`) | 2026-12-16 |
| Criteria | SV-05.1 to SV-05.8, AC-01.1 to AC-01.8 (tests name them; the adviser ticks them at the fold) | 2026-12-16 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/instance-settings-and-accounts`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 32 runs) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1 (the 1 MiB import at about 1,100 to 1,200 ms on a slower runner kind), RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and the core's auto layout timing test on macOS. A part that adds or renames a CI job says so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The server's layers (`10-architecture.md`, Server patterns): each feature folder (`features/instance/`, `features/accounts/`, `features/auth/`) holds `routes.rs`, `handlers.rs` (thin), `service.rs` (the rules), `repository.rs` (the port), `dto.rs`; SQL only in `infrastructure/db/{sqlite.rs, postgres.rs}`; every port method has both adapters with the same behavior; `AppState` holds `Arc<dyn ...>` ports.
- Never edit an applied migration; add numbered files, the same version and name in `migrations/sqlite/` and `migrations/postgres/`. Times are RFC 3339 text and ids `TEXT` in both, as before.
- Server tests that open a database go through `test_database` (`tests/common/test_database.rs`), so they run on SQLite and on PostgreSQL; a new test file is added to `databaseTestFiles` or `otherTestFiles` in `scripts/ci/server-tests-on-both-databases.ts`.
- API errors are `{"error":{"code","message"}}` through `AppError`; field errors are `invalid_fields` (server-accounts D6). Passwords and session tokens never reach a log line or an error message (SV-04.6's test reads every log line).
- Dependencies pinned `=x.y.z`, only the features needed, `scripts/ci/crate-licenses.ts` passes.
- Test passwords built at run time (CodeQL flags literals). Rust tests name criteria with `// AC: <ID>` above `#[test]` or `#[tokio::test]`; Vitest and Playwright tests name them in the title.
- The app: new pages (`/sign-up`, `/settings/...`) live only in the server build (`loadServerOnlyPage`, server-accounts D20) and follow `/login` and `/setup`: the shared components in `@dbtablesketch/ui`, strings in `lib/i18n/en.ts`, design tokens only, axe clean. Static mode behaves as before.
- Playwright tests against the server go in `apps/web/tests/server/<area>-<feature>.spec.ts`, each test on its own fresh server (`server-fixture.ts`). Never run Playwright locally; CI's `server e2e` job runs them.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`. App: the changed package's Vitest and `bun run check`.
- No user-visible change until part 7, which adds the `CHANGELOG.md` lines. Never read a file through a path with a glob or `..` outside the worktree. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/instance-settings-and-accounts/`.

## Shared result files

- `crates/dbtablesketch-server/migrations/sqlite/` and `migrations/postgres/`: each part that adds a table adds the same numbered migration to both.
- `crates/dbtablesketch-server/config.example.toml`: a new startup setting adds its block (SV-01.7).
- `scripts/ci/server-tests-on-both-databases.ts`: each new server test file is listed there.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-instance-settings-api.md` | opus | #750 | The instance settings table, `GET` and `PUT /api/instance/settings` for the admin with validation and defaults, kept across a restart (SV-05.2 to SV-05.5) |
| 2 | `part-02-sign-up-api.md` | opus | #751 | `GET /api/instance/public` and `POST /api/auth/sign-up` creating a member, closed while sign-up is off, one account per email (SV-05.6 API half, SV-05.7, AC-01.2, AC-01.3) |
| 3 | `part-03-account-api.md` | opus | #752 | `GET` and `PATCH /api/account`, `POST /api/account/password` keeping only this session, wrong passwords counted by the sign-in limit (AC-01.5 API half, AC-01.6, AC-01.7) |
| 4 | `part-04-diagram-size-bound.md` | opus | #753 | `DBTABLESKETCH_MAX_DIAGRAM_BYTES` (64 MiB) in place of the 32 MiB constant, 413 `diagram_too_large`, and the editor's message with the changes kept (SV-05.8) |
| 5 | `part-05-sign-up-page.md` | opus | #754 | `/sign-up`, the link on `/login` only while sign-up is open, the closed message, signed-in visitors sent to `/` (SV-05.6 page half, AC-01.1, AC-01.4) |
| 6 | `part-06-settings-pages.md` | opus | #755 | The settings layout and navigation, `/settings/instance` for the admin, a member sent to `/settings/account` (SV-05.1, SV-05.5 page half) |
| 7 | `part-07-account-page-and-ready.md` | opus | #756 | `/settings/account` with name, email, password, Sign out and Sign out everywhere; the CHANGELOG lines and the pull request ready (AC-01.5, AC-01.8) |

## Status

- [x] Plan drafted 2026-12-16.
- [x] Part 1 Instance settings API (SV-05.2 to SV-05.5)
- [x] Part 2 Sign-up API (SV-05.6, SV-05.7, AC-01.2, AC-01.3)
- [x] Part 3 Account API (AC-01.5, AC-01.6, AC-01.7)
- [x] Part 4 Diagram size bound (SV-05.8)
- [x] Part 5 Sign-up page (SV-05.6, AC-01.1, AC-01.4)
- [x] Part 6 Settings pages (SV-05.1, SV-05.5)
- [ ] Part 7 Account page and ready (AC-01.5, AC-01.8)

## Decisions

- D1 (2026-12-16, adviser): SV-05 and AC-01 are one task, as SV-03 and SV-04 were: SV-05.6 is AC-01's sign-up while it is closed, SV-05.1 sends a member to AC-01.5's `/settings/account`, and a member exists only through AC-01's sign-up. The Phase 1b order becomes SV-05 with AC-01, then SV-02, SV-08, SV-09, AC-02.
- D2 (2026-12-16, adviser): the instance settings are `sign_up_open` (boolean, `false` on a new instance, SV-05.5) and `update_check` (`off`, `manual` or `daily`, `off` on a new instance, SV-08.1); SV-08 uses `update_check` later. They are stored one row per key (`instance_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)`, the value as JSON text), so a later setting needs no migration; a key with no row reads its default. The list of keys, types and defaults is one registry in `features/instance/`, never a growing `match` (AGENTS.md).
- D3 (2026-12-16, adviser): `GET /api/instance/public` answers `{"sign_up_open": ...}` now; SV-09.3 adds `source_url` when it is built, and its test checks the exact set of keys.
- D4 (2026-12-16, adviser): SV-05.8 replaces server-storage's D8 (a fixed 32 MiB limit, 413 `body_too_large`) on the diagram routes with the startup setting `DBTABLESKETCH_MAX_DIAGRAM_BYTES` (default 64 MiB, 413 `diagram_too_large`); the thumbnail route keeps its 256 KiB and `body_too_large`.
- D5 (2026-12-16, adviser): "the dashboard" in AC-01.1 and AC-01.4 is the start page `/` until DM-01 builds it, as server-accounts' D3.
- D6 (2026-12-16, part 1): an unknown instance setting is answered under its own key (`fields.<key>`, code `unknown_setting`, message "This instance has no setting with this name."), so several unknown keys are each reported. For that `FieldError.field` is now `Cow<'static, str>` (no longer `Copy`); every existing answer is the same, and existing rules write `field: Cow::Borrowed("...")`. The other codes: `setting_boolean_required` ("Give true or false.") and `update_check_invalid` ("Choose off, manual or daily."). A member gets 403 `forbidden` on `PUT` before the body is read, so a bad body from a member is still 403.

- D7 (2026-12-16, part 2): `create_member` uses `INSERT ... ON CONFLICT DO NOTHING` on both databases (no conflict target, so PostgreSQL's unique `lower(email)` index and SQLite's `UNIQUE COLLATE NOCASE` column both skip the clash in the insert's own statement); `None` when no row was inserted. Sign-up checks, before the body is read, the setting (403 `sign_up_closed`) and then the address's lock alone (`SignInLimiter::address_locked_until`, new, since the email is in the body); `SignUpService::sign_up` checks both again and then the email's own lock from that address, so five clashes on one email lock that email there (also for sign-in, one shared limiter) and twenty over any emails lock the address. `GET /api/instance/public` is in `PATHS_OPEN_BEFORE_SETUP` and answers the stored value, `false` before setup.
- D8 (2026-12-16, part 3): a missing or wrong current password is its own error, `AppError::WrongPassword` (422 `wrong_password`, "Your current password is missing or wrong."), whose answer also holds `fields.current_password` with the same code, so the page can show it under the field. A missing or empty one is not counted; a wrong one is `record_failure(address, the stored email)`; a right one is `record_success`, as sign-in. The lock is checked before the password on the stored email and, for an email change, on the new one; a clash (409 `email_taken`) counts for the new email from the address, as sign-up's (D7), so the page cannot test many emails. A name-only `PATCH` never checks the lock. An email equal to the stored one without ASCII case needs no password and is stored as sent (trimmed). `update_profile` is one `UPDATE ... RETURNING` on both databases, and a unique index failure (`is_unique_violation` in `infrastructure/db/mod.rs`, sqlx's `DatabaseError::is_unique_violation`: PostgreSQL `23505`, SQLite `SQLITE_CONSTRAINT_UNIQUE`) is `EmailTaken`. `change_password` checks the lock, the current password, then the new one under `new_password`. `CurrentUser.session_token_hash` is left out of its `Debug`.
- D9 (2026-12-16, part 6): the request code of `AuthClient` moved to `apps/web/src/lib/server-api/server-api-request.ts` (`ServerApiRequester.send(method, path, body?)` with `GET`, `POST`, `PUT`, `PATCH` and any JSON body; `AuthRequestError`, `FieldError`, the codes and `retryAfterSecondsOf` live there and `auth-client.ts` re-exports them, so existing imports are unchanged). The instance settings have their own `InstanceSettingsClient` (`instance-settings-client.ts`: `readSettings()`, `saveSettings(changes)` with only the changed keys, page names `isSignUpOpen` and `updateCheck` mapped through `instanceSettingWireKeys`). The settings layout reads the user once into a `SettingsSession` (`lib/features/settings/settings-session.svelte.ts`, Svelte context: `status`, `user`, `isAdmin`); a signed-out answer goes to `/login?next=<path>`. The way in is a "Settings" link (user-cog icon) in the start page's header, server build only; the editor's menus are unchanged.
- D10 (2026-12-16, adviser): `/settings/instance` shows only Public sign-up until SV-08 builds the update check; the `update_check` setting stays in the API (SV-05.3, SV-05.5). Reason: a page offers only what works today, and part 6's hints described a check that does not run yet. SV-08 adds the control back with SV-08.1.

## Handoff

- Done: parts 1 to 6. Part 6: `ServerApiRequester` (D9) shared by `AuthClient` and the new `InstanceSettingsClient` (Vitest `instance-settings-client.test.ts`, 5 tests). New routes, server build only: `routes/settings/+layout.ts` (`loadServerOnlyPage`), `+layout.svelte` (top bar back to `/`, h1 "Settings", `nav` "Settings sections" with Account for everyone and Instance only while `session.isAdmin`, the section beside it; loading, failed with Try again, signed-out goes to `/login?next=`), `+page.ts` (`/settings` redirects 307 to `/settings/account`), `instance/+page.svelte` (a member goes to `/settings/account` with `replaceState` before anything shows; the admin sees the "Public sign-up" switch (`role="switch"` checkbox) and "Update check" radios Off, Manual, Daily with a line each; Save, disabled until something changed, sends only the changed keys, shows "Settings saved." (`data-testid="settings-saved"`), field errors under their field by API key, a 403 `forbidden` opens Account), `account/+page.svelte` (first version: name and email read-only, `data-testid="account-name"` and `"account-email"`, from `useSettingsSession()`; no form yet). Each page sets its own `<title>`; the layout sets none. Strings in `messages.settingsPages`. The start page's header has "Settings" in the server build (D9). New `apps/web/tests/server/settings-pages.spec.ts` (5 tests: SV-05.1 admin saves and reloads, SV-05.1 member has no Instance and is sent to Account, SV-05.1 the start page link, SV-05.5 off on a new instance and turned on with `GET /api/instance/public` then `true`, SV-05.1 axe on both pages; not run locally). Locally: server-api Vitest 27 pass, format and lint pass; `bun run check`'s typecheck fails only on the WASM build outputs this worktree has not built (gitignored, unrelated). No Rust change.
- Left: part 7. It turns `routes/settings/account/+page.svelte` into the full page (name, email, password, Sign out, Sign out everywhere), reading the user from `useSettingsSession()` (set `session.user` after a save so the layout stays current); its client can be a new `AccountClient` on `ServerApiRequester` (`PATCH` is already allowed). Show `fields.current_password` on 422 `wrong_password`, `fields.name`/`fields.email` on `invalid_fields`, 409 `email_taken` under the email, 429 with `Retry-After`; `POST /api/account/password` with `fields.new_password`. The update check hints in `messages.settingsPages.updateCheckHints` describe what each mode does once SV-08 builds the check; the page only stores the mode (part 6's plan), so part 7's CHANGELOG line should say the mode is stored, not that the check runs. CHANGELOG lines also cover SV-05.8 and the sign-up page (see part 5's note) and the instance settings page.
- Decisions: D6 (part 1), D7 (part 2), D8 (part 3), D9 (part 6); parts 4 and 5 none.
- Files: part 6 changed `apps/web/src/lib/server-api/{server-api-request.ts (new), auth-client.ts, instance-settings-client.ts (new), instance-settings-client.test.ts (new)}`, `apps/web/src/lib/features/settings/settings-session.svelte.ts` (new), `apps/web/src/lib/i18n/en.ts`, `apps/web/src/routes/+page.svelte`, `apps/web/src/routes/settings/{+layout.ts, +layout.svelte, +page.ts, instance/+page.svelte, account/+page.svelte}` (new), `apps/web/tests/server/settings-pages.spec.ts` (new). No new CI job.
- CI: see part 6's head commit on #757.
- Open questions: none.
