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
- [x] Part 4 Guards (SV-03.1, SV-03.4, SV-03.6, SV-04.13, SV-04.14) (2026-12-13)
- [x] Part 5 Rate limit and logs (SV-04.11, SV-04.12, SV-04.6) (2026-12-13)
- [x] Part 6 reset-password (SV-04.15) (2026-12-13)
- [x] Part 7 The setup and login pages (SV-03.2, SV-04.1) (2026-12-13)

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
- D12 (2026-12-13, part 4): the setup guard asks `SetupState::has_any_user()` through `RememberedSetupState` (`features/auth/guards.rs`), which `AppState::with_database` wraps around the database: once it answers `true` it never asks again, since no feature removes the last user. A later feature that can (AC-02 deleting accounts, if the last admin may go) must drop or reset it. The debug build's test paths (`/api/test/`, SV-01.9's shutdown test) are open before setup like `/api/health` and `/api/setup`.
- D13 (2026-12-13, part 4): setup checks in this order: 409 `already_set_up` (asked first, so a second setup gets 409 whatever its token or fields), 403 `setup_token_invalid` ("The setup token is missing or wrong."), 422 `invalid_fields`. `GET /api/setup` answers `{"token_required": bool}` before setup and 409 `already_set_up` after. The token is `DBTABLESKETCH_SETUP_TOKEN` (`--setup-token`, `setup_token`, fourth in `--help` after `public_url`); an empty value counts as not set. `Settings::setup_token` is a `SecretSetting` (its `Debug` prints `[hidden]`); `AppState::setup_token` is a `SetupToken` that keeps only the SHA-256 and compares digests by XOR-folding every byte (no crate). The startup warning is in `main.rs` `run` (the startup line is there, not in `lib.rs`), at `warn`, right after the `listening` line; its test is in `tests/binary.rs`, which starts the binary.
- D14 (2026-12-13, part 4): the cross-origin check (`refuse_cross_origin_requests`, outside `require_setup` on `api_routes`) compares origins as scheme plus lowercase host and port, without the scheme's default port (`:80`, `:443`). With a public URL the `Origin` must equal its origin; without one only the host and port must equal the `Host` header (or the URI's authority), since the scheme is unknown behind a proxy. `X-Forwarded-Host` is not read. `Origin: null` or one that is not `http(s)://host` is another site. Message "This request came from another site.". `setup_required`'s message is "Set up this server first.".
- D15 (2026-12-13, part 4): page paths decide in `routes::page_redirect`, in order: no user, every page but `/setup` to `/setup`; `/login` and `/sign-up` always serve the page (signed in too; the page may move on itself); `/setup` to `/` signed in, else `/login` without `next`; any other page signed out to `/login?next=` with the path and query, every byte but RFC 3986's unreserved ones as `%XX` (`guards::sign_in_page_location`). Signed in is read with `CurrentUser::from_request_parts`, so a page visit renews the session too (D9).
- D16 (2026-12-13, part 5): the sign-in limit (`features/auth/sign_in_limit.rs`, `SignInLimiter` in `AppState::sign_in_limiter`) is a sliding 15-minute window: a list is locked while it holds the limit's count of failures (5 per email from an address, 20 per address), until the failure that keeps it there leaves the window (`unlock_time`); `Retry-After` is the later of the two locks in whole seconds, rounded up, at least 1. `SessionService::sign_in` asks the limiter first (before the field checks and the password), counts only `invalid_credentials` as a failure and clears the email's count on success (the address total stays). Emails are keyed trimmed and lowercase. 429 message "Too many failed sign-ins. Try again later.". Concurrent sign-ins between the check and the count can pass a few extra guesses; accepted.
- D17 (2026-12-13, part 5): `ClientAddress` (`features/auth/client_address.rs`) reads `ConnectInfo<SocketAddr>`, which `serve` now adds (`into_make_service_with_connect_info`); a request without it (router tests that do not insert one) counts as `UNKNOWN_CLIENT_ADDRESS` (`0.0.0.0`) instead of failing. With `trust_proxy` the first comma-separated `X-Forwarded-For` value that parses as an IP address wins, else the connection's address. `DBTABLESKETCH_TRUST_PROXY` (`--trust-proxy`, `trust_proxy`, fifth in `--help` after `setup_token`) takes `true` or `false` (anything else stops the binary: "true or false"; the TOML file takes a boolean); `Settings::trust_proxy: bool`, `AppState::{trust_proxy, with_trust_proxy}`.
- D18 (2026-12-13, part 5): SV-04.6's test (`tests/secrets.rs`) sets a process-wide `trace` subscriber, so it sees the blocking threads (argon2) and the database's threads too; it must stay the only test in its binary. CodeQL (`rust/cleartext-logging`, high) reads a variable named like a secret (`secret_name`) in an assertion message as logging a secret, in tests too, and fails the required check: the label of what is checked is `what_is_checked`, and no name printed in a message reads as a secret (D8's rule for passwords, applied to messages). No leak was found; as hardening `CommandLine` and `SettingsFile` in `config.rs` lost `Debug`, since they hold the setup token.
- D19 (2026-12-13, part 6): `reset-password` is a clap subcommand of `CommandLine` (`CommandLineSubcommand::ResetPassword { email, password_stdin }`, `disable_help_subcommand`); every setting flag is `global = true`, so it works before or after the subcommand. `load_startup` returns `Startup { settings, command: ServerCommand::{Serve, ResetPassword(ResetPasswordArguments { email, is_password_from_stdin })} }`; `load_settings` stays as its settings half, so SV-01.5 to SV-01.7's tests are unchanged. The command logs to standard error (stdout keeps its result line), finds the user before it reads a password (an unknown email stops before any prompt), and prompts with `rpassword` `=7.5.5` (Apache-2.0, needs only `libc` and `rtoolbox`; it writes the prompt to the terminal, not stdout). The rules are `PasswordResetService::{user_with_email, reset_password}` in `features/accounts/reset_password.rs` (`PasswordResetError`, whose `Display` is the printed message); storing the hash and deleting the sessions are two statements, not one transaction: if deleting fails the command exits 1 and the operator runs it again.
- D20 (2026-12-13, part 7): the pages are `routes/setup/` and `routes/login/`; each `+page.ts` is `loadServerOnlyPage` (`#lib/server-api/server-only-page.ts`), which throws SvelteKit's 404 outside the server build, so the static build shows its not-found page there. Requests go through `AuthClient` (`#lib/server-api/auth-client.ts`: `setupStatus()` answering `{ isSetUp: true }` for 409 `already_set_up`, `setUp()`, `signIn()`; every failure an `AuthRequestError` with `code`, `status`, `fields`, `retryAfterSeconds`, plus its own codes `unreachable` and `unexpected_answer` with the page's messages). `next` is followed by `pageAfterSignIn(next, origin)` (`#lib/server-api/page-after-sign-in.ts`): exactly one leading `/`, not `//` or `/\`, and the same origin once parsed, else `/`. Both pages navigate with client-side `goto` and `replaceState`. shadcn-svelte's `input` and `label` were added to `@dbtablesketch/ui` from its registry (as the CLI writes them, `$UTILS$` as `@dbtablesketch/ui/utils`, formatted); the form pieces are `#lib/features/accounts/{account-form-field, account-page-frame, form-problem}.svelte`, the strings `messages.accountPages`. The server e2e fixture takes `serverSettings` (a Playwright option, extra environment settings for the binary).

## Handoff

- Done: parts 1 to 7. Part 7 (D20): `/setup` (name, email, password, the setup token when `GET /api/setup` says `token_required`; 422 field errors under each field, 403 `setup_token_invalid` on the token field, 409 `already_set_up` goes to `/login`, success to `/`) and `/login` (email, password; the server's message for 401 and 429, the latter with "You can try again in N minutes." from `Retry-After`; success to `pageAfterSignIn`). Focus starts on the first field, Enter submits, the first refused field takes focus. The `CHANGELOG.md` line under Unreleased.
- Tests: Vitest `apps/web/src/lib/server-api/{auth-client, page-after-sign-in}.test.ts` (fake `fetch`; SV-03.2, SV-03.4, SV-03.6, SV-04.1 in titles where the page half is tested). Playwright on the server harness: `apps/web/tests/server/setup-page.spec.ts` (SV-03.2 twice, SV-03.4 twice, SV-03.6 with and without a token) and `login-page.spec.ts` (SV-04.1: the redirect's `next`, a typed `next`, `https://example.com` and `//example.com` to `/`, a wrong password), shared steps in `account-steps.ts`. Not run locally (no Playwright on the laptop); CI runs them in the server e2e job. Before setup every API path but `/api/setup` and `/api/health` answers 409 `setup_required` (D12), `GET /api/auth/session` too, so `signedInUser` (401 as null) is only read once a user exists.
- Local checks: `bun run check`, `bunx --bun vitest run` in `apps/web` (all pass), `bun run build:server` builds. No Rust changed, no CI job added or renamed.
- Left: the adviser's checks, the fold (tick SV-03.1 to SV-03.6 and SV-04.1 to SV-04.15 whose tests cover them) and the merge of #729. The acceptance text quotes "Email or password is incorrect" without the period the server sends (D10); the page shows the server's message.
- Decisions: D1 to D20.
- Files: (part 7) `apps/web/src/routes/{setup, login}/{+page.ts, +page.svelte}`, `apps/web/src/lib/server-api/{auth-client.ts, auth-client.test.ts, page-after-sign-in.ts, page-after-sign-in.test.ts, server-only-page.ts}`, `apps/web/src/lib/features/accounts/{account-form-field, account-page-frame, form-problem}.svelte`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/server/{server-fixture.ts, account-steps.ts, setup-page.spec.ts, login-page.spec.ts}`, `packages/ui/src/lib/components/ui/{input, label}/`, `CHANGELOG.md`.
- Open questions: none.
