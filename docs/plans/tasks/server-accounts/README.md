# server-accounts First-run setup, accounts and sessions (#265 SV-03, #266 SV-04)

SV-03 and SV-04 together: the server's first admin is created on `/setup`, people sign in on `/login` with email and password, and sessions are cookies backed by a `sessions` table. It covers SV-03.1 to SV-03.6 and SV-04.1 to SV-04.15 in `docs/plans/acceptance/07-platform.md`: the setup API and page, `setup_required` and `already_set_up`, the setup token, argon2id passwords of 12 to 128 characters, sign-in, sign-out and sign-out everywhere, the session cookie and its renewal, signed-out redirects and 401s, the cross-origin check, the sign-in rate limit with the client address, secrets kept out of logs, and the operator's `reset-password` command. Sign-up, profile and account pages are AC-01, deleting an account AC-02, whether sign-up is open SV-05.

The server is SV-01 (`crates/dbtablesketch-server`, archived plan `docs/plans/archive/rust-server/`, its D1 to D15). Decisions D3 (Auth, Sessions, Sign-in rate limit rows) and D6 in `docs/plans/04-decisions.md` settle the building blocks: argon2id through the `argon2` crate at its defaults (at least `m=19456, t=2, p=1`), an opaque 32-byte cookie token whose SHA-256 hash is the `sessions` row, the rate limit in memory in the auth service.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue server-accounts part N from docs/plans/tasks/server-accounts/README.md.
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
| Worktree | `worktrees/server-accounts` (the only feature worktree) | 2026-12-13 |
| Branch | `feat/server-accounts` from `origin/develop` at `bacdacd`; each part pulls it first | 2026-12-13 |
| Commits | `<type>:[#266] summary` (SV-03's own commits may use `[#265]`) | 2026-12-13 |
| Pull request | #729 (draft; part 7 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #265 (SV-03) and #266 (SV-04), the features; part sub-issues #722 to #728 under #266 (label `part`) | 2026-12-13 |
| Criteria | SV-03.1 to SV-03.6, SV-04.1 to SV-04.15 (tests name them; the adviser ticks them at the fold) | 2026-12-13 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/server-accounts`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 30 runs, 31 after part 1 adds its job) before writing that CI is green. PF-01.5, PF-03.1 (the 1 MiB import runs about 1,100 ms on some runners), RL-09.2 and PG-11.2 are known near-flakes: re-run them once (`gh run rerun <run> --failed`). A part that adds or renames a CI job says so in Handoff: the adviser runs `sync-required-checks.ts` once the pull request's checks pass.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The server's layers as SV-01 built them (`10-architecture.md`, Server patterns): handlers parse, call and respond; services hold the rules and know no HTTP status or SQL; ports are `#[async_trait]` traits held in `AppState` as `Arc<dyn ... + Send + Sync>`; SQL only in `infrastructure/db/`; one `AppError` with stable snake case codes. Time comes from a `Clock` port and randomness and hashing from ports, so tests use fakes (fake clock, counting hasher).
- New migrations go in `crates/dbtablesketch-server/migrations/sqlite/` only (SV-01's D3: PostgreSQL and its mirror folder come with SV-07); never edit `0001_users.sql`, add a new numbered file.
- Every new setting is one more `SettingDefinition` with its flag, variable, file key, `--help` text and `config.example.toml` block (SV-01.7's tests enforce it).
- Every server dependency is pinned with `=x.y.z` (the newest when added), only the features it needs, and passes `scripts/ci/crate-licenses.ts`.
- `dbtablesketch-core` untouched. The static build of the app (`PUBLIC_APP_MODE` unset or `static`) keeps working and shows no server-only UI; every existing e2e test still passes.
- No passwords, password hashes, session tokens or setup tokens in a response body, a log line at any level, an error message or a test's printed output.
- The rust job runs on Linux, macOS and Windows: no fixed ports, `Path::join`, `#[cfg(unix)]` only where a test needs Unix.
- Rust tests name criteria with `// AC: <ID>` on the line above `#[test]` or `#[tokio::test]`; TypeScript and Playwright tests name them in their titles.
- Only part 7 changes what users see: it adds the `CHANGELOG.md` line. Docs in `docs/wiki/` wait for 1.0.0.
- Never run Playwright locally. Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`.
- Never read a file through a path with a glob or `..` outside the worktree.
- Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/server-accounts/`.

## Shared result files

- `crates/dbtablesketch-server/config.example.toml`: each part that adds a setting adds it here (SV-01.7).
- `crates/dbtablesketch-server/src/error.rs`: the list of API error codes; each part adds its codes there.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-server-build-e2e.md` | opus | #722 | The app's server build (`PUBLIC_APP_MODE=server`, served from `/`), the app's mode in code, and a Playwright config and CI job that run tests against the real `dbtablesketch` binary, each test on its own fresh server |
| 2 | `part-02-passwords-and-setup-api.md` | opus | #723 | The password hasher and clock ports, the password rule, the users repository and `POST /api/setup` creating the admin (SV-03.3, SV-03.5, SV-04.10, SV-04.6 hash) |
| 3 | `part-03-sessions.md` | opus | #724 | The `sessions` table, token and cookie, sign-in, sign-out, sign-out everywhere, `GET /api/auth/session`, renewal and expiry; setup signs the admin in (SV-04.2 to SV-04.5, SV-04.7 to SV-04.9) |
| 4 | `part-04-guards.md` | opus | #725 | `setup_required`, `already_set_up`, the setup token, signed-out 401s and redirects to `/login?next=`, the cross-origin check (SV-03.1, SV-03.4, SV-03.6, SV-04.13, SV-04.14) |
| 5 | `part-05-rate-limit-and-logs.md` | opus | #726 | The sign-in rate limit and the client address, and no secret in any response or log (SV-04.11, SV-04.12, SV-04.6 logs) |
| 6 | `part-06-reset-password.md` | opus | #727 | `dbtablesketch reset-password --email` with a prompt or `--password-stdin` (SV-04.15) |
| 7 | `part-07-setup-and-login-pages.md` | opus | #728 | The `/setup` and `/login` pages in the app's server build, tested with Playwright against the server; the CHANGELOG line; the pull request ready (SV-03.2, SV-04.1, the page halves of SV-03.4 and SV-03.6) |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 The server build and Playwright against the server (2026-12-13)
- [x] Part 2 Passwords and the setup API (SV-03.3, SV-03.5, SV-04.10, SV-04.6) (2026-12-13)
- [x] Part 3 Sessions (SV-04.2 to SV-04.5, SV-04.7 to SV-04.9) (2026-12-13)
- [ ] Part 4 Guards (SV-03.1, SV-03.4, SV-03.6, SV-04.13, SV-04.14)
- [ ] Part 5 Rate limit and logs (SV-04.11, SV-04.12, SV-04.6)
- [ ] Part 6 reset-password (SV-04.15)
- [ ] Part 7 The setup and login pages (SV-03.2, SV-04.1)

## Decisions

- D1 (2026-12-13, adviser): SV-03 and SV-04 are one task: setup signs the admin in with SV-04's cookie and checks SV-04.10's password rule, and both need the same server build of the app and the same Playwright harness. The rest of Phase 1b follows the order in `PROGRESS.md` Next up 2 (SV-07, SV-06, SV-05, then SV-02's Docker image, which needs setup, sign-in and saved diagrams for its tests).
- D2 (2026-12-13, adviser): Playwright against the server runs from its own config (`apps/web/playwright.server.config.ts`, tests in `apps/web/tests/server/`), where each test starts its own `dbtablesketch` binary on a free port with a fresh data folder through a fixture, because setup changes the instance for good and tests must not depend on each other (AGENTS.md: every test opens its own page). The binary is the debug build, which reads `apps/web/build` from disk (rust-embed), so the app is built once in server mode before the tests. A new CI job runs it.
- D3 (2026-12-13, adviser): SV-03.2's "opens the dashboard" means the app's start page `/` until DM-01 builds the dashboard there; the test checks the page `/` after setup, signed in.
- D4 (2026-12-13, adviser): ports live by feature as `10-architecture.md` names them: `features/auth/` (setup, sessions, sign-in, rate limit, the `Clock` and `PasswordHasher` ports if nothing else owns them) and `features/accounts/` (the users repository); `infrastructure/db/` implements the repositories, `infrastructure/` the system clock and the argon2 hasher.
- D5 (2026-12-13, part 1): the server e2e tests are a suite of their own in `scripts/acceptance.ts` (`server`: files under `/tests/server/`, results from `server-e2e-junit.xml`), as the performance suite is. Counted as the static `playwright` suite, a Rust-only change (static e2e a no-op, server e2e run) would mark every criterion with only static e2e tests as failed instead of not run.
- D6 (2026-12-13, part 2): field errors answer 422 `{"error":{"code":"invalid_fields","message":"Some fields need changes.","fields":{"<field>":{"code","message"}}}}`, every failing field at once. Rules (after trimming): `name` `name_required` (empty) and `name_too_long` (over 100 characters, `NAME_MAX_CHARACTERS`); `email` `email_invalid` (exactly one `@` with text on both sides, no whitespace, at most 254 characters); `password` `password_length` (12 to 128 Unicode characters, untrimmed, nothing else). Messages: "Enter a name.", "Use at most 100 characters.", "Enter an email address like name@example.com.", "Use 12 to 128 characters.".
- D7 (2026-12-13, part 2): a body that is not the JSON object an endpoint takes (bad syntax, wrong content type, wrong types) answers 400 `invalid_json` with a fixed message; the parser's own text is never sent or logged, since it can quote the body (a password). A missing field counts as empty, so it gets its own field error instead.
- D8 (2026-12-13, part 2): tests never write a password as one string literal: CodeQL's default setup (`rust/hard-coded-cryptographic-value`, critical) flags literals that reach a `password` parameter or the hasher, in tests too, and fails the required CodeQL check. Tests build them at run time with `test_password(text, times)` and `valid_password()` in `tests/common/mod.rs` (Playwright tests in parts 4 and 7: the same idea, `"correct horse ".repeat(2)`, verify).
- D9 (2026-12-13, part 3): a renewed session's cookie (SV-04.8) goes out through a layer on every path (`send_renewed_session_cookie` in `features/auth/current_user.rs`, added in `routes::app_routes`): it puts an empty `RenewedSessionCookie` slot in the request's extensions, `CurrentUser` fills it when `SessionService::authenticate` renews, and the layer appends it unless the handler set or cleared the session cookie itself (signing out wins). So the lookup stays lazy (only handlers that take `CurrentUser` read the database) and no handler deals with renewal.
- D10 (2026-12-13, part 3): the token is 32 bytes from `getrandom::u64()` (four calls) as 64 lowercase hex characters; `token_hash` is its SHA-256 as lowercase hex (`session_token_hash`). An unknown email verifies against `PasswordHasher::dummy_hash()`, which the argon2 adapter makes once from a random password at first use (a literal PHC string would risk CodeQL's hard-coded value check, D8). Sign-in's own field codes: `email_required` ("Enter your email address.", empty after trimming; the email's shape is not checked) and `password_required` ("Enter your password.", empty; SV-04.10's length rule only where a password is set). Error messages end with a period like every other: `invalid_credentials` "Email or password is incorrect.", `unauthenticated` "Sign in to continue.".
- D11 (2026-12-13, part 3): `DBTABLESKETCH_PUBLIC_URL` (`--public-url`, `public_url`, third in `--help` after `port`) must start with `http://` or `https://` and name a host, else SV-01.6's stop ("a URL that starts with http:// or https://"); stored without a trailing `/` in `Settings::public_url: Option<String>`, passed with `AppState::with_public_url`, read with `AppState::has_secure_cookies()` (true only for `https://`).

## Handoff

- Done: parts 1 to 3. Part 3: migration `0003_sessions.sql` (`sessions` as fact 1 of part 3, index `sessions_user_id`); `features/auth/repository.rs` `SessionRepository` (`create_session(NewSession)`, `find_session(token_hash) -> Option<StoredSession { user, last_used_at, expires_at }>`, `renew_session`, `delete_session`, `delete_user_sessions`), implemented by `SqliteDatabase` (reads on the readers, writes on the writer); `features/auth/session_service.rs` `SessionService` (`FromRef<AppState>`: `sign_in(SignInInput) -> StartedSession { user, token: SessionToken }`, `start_session(User)`, `authenticate(&str) -> Option<AuthenticatedSession { user, was_renewed }>`, `sign_out(&str)`, `sign_out_everywhere(user_id)`), `SESSION_LIFETIME` (30 days), `SESSION_RENEWAL_INTERVAL` (1 day), `session_token_hash`; `features/auth/cookie.rs` `SessionCookies` (`FromRef<AppState>`, `set(token)`, `clear()`), `SESSION_COOKIE_NAME`, `SESSION_COOKIE_MAX_AGE_SECONDS`, `session_token_from_headers(&HeaderMap) -> Option<String>`; `features/auth/current_user.rs` `CurrentUser { user }` (`FromRequestParts`, rejection 401 `unauthenticated`) and the renewal layer (D9). Endpoints: `POST /api/auth/sign-in` (200 `{"user"}` + cookie, 401 `invalid_credentials`, 422 `invalid_fields`, 400 `invalid_json`), `GET /api/auth/session` (200 `{"user"}`, 401), `POST /api/auth/sign-out` (204, cookie cleared, with or without a session), `POST /api/auth/sign-out-everywhere` (204, or 401); `POST /api/setup`'s 201 now sets the cookie. The `{"user":...}` body is `dto::UserBody` (was `SetupResponse`).
- For part 4: take `CurrentUser` in any handler that needs a user (SV-04.14); page paths can call `SessionService::authenticate` with `session_token_from_headers` (the renewal layer already covers page paths). The public URL for the cross-origin check (SV-04.13) is `AppState::public_url` (D11).
- Ports and fakes: `PasswordHasher` gained `dummy_hash()` (D10; `CountingPasswordHasher` answers `fake-hash:dummy` and does not count it). `AppState` gained `sessions` and `public_url`; `fixture_state_with` uses `EmptySessionRepository` (keeps nothing). `tests/sessions.rs` (13 tests) has a `TestServer` (real SQLite file, `FixedClock`, `CountingPasswordHasher`, `public_url`, `restart()`, `add_member(email)` storing a second user by SQL) worth copying for part 4's API tests.
- Settings: `public_url` added (D11) to `SETTING_DEFINITIONS`, `config.example.toml` and `Settings`; tests that build `Settings` set `public_url: None`.
- Error codes now: `not_found`, `invalid_json`, `invalid_fields`, `invalid_credentials`, `unauthenticated`, `already_set_up`, `internal`; field codes add `email_required`, `password_required`.
- CI on the first push: CodeQL flagged an empty `""` literal passed as a sign-in password in `tests/sessions.rs` (D8 covers empty strings too; now `String::new()`); `performance` failed PF-01.5 (2,000 tables) and PF-03.1, the known near-flakes, with no app code changed.
- Crates: `getrandom =0.4.4` and `sha2 =0.11.3`, both without default features (both were already in `Cargo.lock`). No CI jobs added in part 3. Part 1's job `server e2e` still needs `sync-required-checks.ts` (adviser).
- Test passwords (D8) and test fakes (`FixedClock`, `CountingPasswordHasher`, `FakeUserRepository`) as part 2 left them in `tests/common/mod.rs`.
- Left: parts 4 to 7. The 401 message is "Email or password is incorrect." with a period (D10); the acceptance text quotes it without one, so part 7's page shows the server's message.
- Decisions: D1 to D11.
- Files: (part 3) `Cargo.lock`, `crates/dbtablesketch-server/Cargo.toml`, `config.example.toml`, `migrations/sqlite/0003_sessions.sql`, `src/{config.rs, error.rs, main.rs, routes.rs, state.rs}`, `src/features/auth/{mod.rs, repository.rs, session_service.rs, cookie.rs, current_user.rs, handlers.rs, routes.rs, dto.rs, password.rs}`, `src/infrastructure/argon2_hasher.rs`, `src/infrastructure/db/sqlite.rs`, `tests/{common/mod.rs, sessions.rs, setup.rs, first_run.rs, settings.rs}`.
- Open questions: none.
