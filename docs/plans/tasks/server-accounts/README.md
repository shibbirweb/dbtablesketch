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
- [ ] Part 2 Passwords and the setup API (SV-03.3, SV-03.5, SV-04.10, SV-04.6)
- [ ] Part 3 Sessions (SV-04.2 to SV-04.5, SV-04.7 to SV-04.9)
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

## Handoff

- Done: part 1. The app's mode: `src/lib/app-mode.ts` (`appModes`, `AppMode`, `appModeFromBuildSetting`, which throws on any value but unset, empty, `static` or `server`), read by `vite.config.ts` into `__APP_MODE__` (declared in `src/app.d.ts`) and exported from `src/lib/app-info.ts` as `appMode` and `isServerMode`; nothing reads them yet. Vitest `src/lib/app-mode.test.ts`. Scripts in `apps/web/package.json`: `build:server` (`PUBLIC_APP_MODE=server`, no base path) and `test:server-e2e` (Playwright with `playwright.server.config.ts`, through `run-exclusive.ts` as `test:e2e`). Both builds and `bun run check`, `bun run test` pass locally.
- Fixture for parts 4 and 7: `import { expect, test } from "./server-fixture";` in `apps/web/tests/server/`. The test-scoped fixture `server` (`{ origin, dataFolder }`) starts `DBTABLESKETCH_BINARY` or `target/debug/dbtablesketch[.exe]` with `--host 127.0.0.1 --port <free> --data-dir <testInfo.outputPath("data")>`, JSON logs and no other `DBTABLESKETCH_` variables, waits for the `listening` line (30 s, then fails with the output) and kills it when the test ends; the server's output is attached to a failed test. `baseURL` is the server's origin (so `page.goto("/setup")` and `request.post("/api/setup")` work) and `storageState` has the first-visit question answered for that origin. Every test gets a fresh server, nothing is shared.
- Smoke tests `tests/server/server-build.spec.ts`: `SV-01.8 ...` (303 to `/setup`, then 200 `text/html; charset=utf-8` with `<title>DBTableSketch</title>` and every `/_app/` file 200) and `SV-01.1 ...` (health and the app's files on the one origin). Fact 5 was off in one point: `/setup` has no SvelteKit route yet, so the app shows its not-found page there, not the start page; the tests check the shell and its files only. Part 7 adds the route.
- CI: new job `server-e2e` (check name `server e2e`), added in this part: the adviser runs `sync-required-checks.ts` once the pull request's checks pass. It runs when the `rust` or `js` area changed (one no-op step otherwise, tested in `workflow-gates.test.ts`), builds the app with `build:server`, then `cargo build -p dbtablesketch-server --locked`, then the tests; uploads `junit-server-e2e` (`server-e2e-junit.xml`) and, on failure, `playwright-results-server-e2e`. `acceptance` and `passed` need it. `workflow-gates.test.ts` now counts five Chromium jobs; `wasm-build.test.ts` checks the job takes the `wasm-modules` artifact before `build:server`.
- Left: parts 2 to 7.
- Decisions: D1 to D5 (D5: the `server` suite in `scripts/acceptance.ts`).
- Files: `apps/web/src/lib/app-mode.ts`, `apps/web/src/lib/app-mode.test.ts`, `apps/web/src/lib/app-info.ts`, `apps/web/src/app.d.ts`, `apps/web/vite.config.ts`, `apps/web/package.json`, `apps/web/playwright.server.config.ts`, `apps/web/tests/server/server-fixture.ts`, `apps/web/tests/server/server-build.spec.ts`, `.github/workflows/ci.yml`, `scripts/acceptance.ts`, `scripts/acceptance.test.ts`, `scripts/ci/workflow-gates.test.ts`, `scripts/ci/wasm-build.test.ts`.
- Open questions: none.
