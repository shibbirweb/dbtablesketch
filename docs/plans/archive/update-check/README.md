# update-check The update check (#270, SV-08)

SV-08: the self-hosted server can tell its admin about a newer release. The admin picks the mode in `/settings/instance` (`off` on a new instance, `manual` or `daily`); the server asks GitHub's Releases API at most once a day, with no retry loop, and only the admin sees the answer: the offered version, its date, its notes as text, a link and the upgrade command for the install method (`docker pull` for the image, a link to the binaries otherwise). It covers SV-08.1 to SV-08.8 in `docs/plans/acceptance/07-platform.md`.

`docs/plans/08-releases.md` (In-app version and update check) and decision D6 in `04-decisions.md` set the shape. It builds on `docs/plans/archive/instance-settings-and-accounts/` (the `update_check` instance setting, its API and `/settings/instance`; its D10 kept the control off the page until this task) and `docs/plans/archive/docker-image/` (the `Dockerfile`, its `APP_CHANNEL` build argument, D8).

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue update-check part N from docs/plans/tasks/update-check/README.md.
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
| Worktree | `worktrees/update-check` (the only feature worktree) | 2026-12-16 |
| Branch | `feat/update-check` from `origin/develop` at `f9fe5080`; each part pulls it first | 2026-12-16 |
| Commits | `<type>:[#270] summary` | 2026-12-16 |
| Pull request | #781 (draft; part 5 marks it ready) | 2026-12-16 |
| CI | every part | 2026-12-16 |
| Issues | #270 (SV-08); part sub-issues #776 to #780 (label `part`) | 2026-12-16 |
| Criteria | SV-08.1 to SV-08.8 (tests name them; the adviser ticks them at the fold) | 2026-12-16 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/update-check`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 38 runs) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1, RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, the core's auto layout timing test on macOS, and `rust (macos-latest)` waiting for a runner until it is cancelled. A part that adds or renames a CI job says so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The domain stays pure (AGENTS.md, Architecture): the offer rules take versions and releases and return an answer, with no I/O; the HTTP request is a port (`ReleaseSource`) with a GitHub adapter in `infrastructure/` and a recording fake in tests; time comes from the existing `Clock` port (`features/auth/clock.rs`, `SystemClock`), so tests move a fake clock and never sleep.
- Dependencies pinned `=x.y.z`, only the features needed, `scripts/ci/crate-licenses.ts` passes (AGPL-compatible licenses only). The server reads documents with `dbtablesketch-core` built without its `import` feature.
- No test ever calls the real GitHub: Rust tests use the fake `ReleaseSource`; Playwright tests route the app's own `/api/instance/update-check` answers (D3). Test passwords built at run time (CodeQL flags literals). Rust tests name criteria with `// AC: <ID>` above `#[test]` or `#[tokio::test]` (never inside the body); Vitest and Playwright tests name them in the title.
- Playwright tests against the server go in `apps/web/tests/server/<area>-<feature>.spec.ts`, each test on its own fresh server (`server-fixture.ts`). Never run Playwright locally; CI's `server e2e` job runs them.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`. App: the changed package's Vitest and `bun run check`.
- No user-visible change until part 5, which adds the `CHANGELOG.md` line. Never read a file through a path with a glob or `..` outside the worktree. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/update-check/`.

## Shared result files

- `crates/dbtablesketch-server/src/features/update_check/` (the feature folder: `offer.rs`, `service.rs`, `repository.rs` or `source.rs` for the port, `handlers.rs`, `routes.rs`, `dto.rs`).
- `crates/dbtablesketch-server/src/infrastructure/github_releases.rs` (the adapter).
- `apps/web/src/routes/settings/instance/+page.svelte` and its Updates section component.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-offer-rules.md` | opus | #776 | The server's build channel (`stable`, `beta`, `dev`) and the pure offer rules: which release a stable or beta install is offered, drafts never, a development build never asks (SV-08.5) |
| 2 | `part-02-github-release-source.md` | opus | #777 | The `ReleaseSource` port, the GitHub adapter (one unauthenticated `GET`, `User-Agent: dbtablesketch/<version>`, 10 second timeout, the release list parsed) and a recording fake (SV-08.3 request half, SV-08.7 failures as one error) |
| 3 | `part-03-check-service-and-api.md` | opus | #778 | The check service and its API: `POST /api/instance/update-check` and the result, the 24 hour cache, no retry before the next click after a failure, `off` never asks, admin only (SV-08.2 server half, SV-08.3, SV-08.7, SV-08.8) |
| 4 | `part-04-daily-check.md` | opus | #779 | The `daily` mode: one check soon after start, then at most once every 24 hours, stopping when the mode changes to `off`, all on the fake clock (SV-08.4) |
| 5 | `part-05-updates-section-and-ready.md` | opus | #780 | The Updates section on `/settings/instance` (mode, running version and channel, Check for updates, the offer with notes as text and the upgrade command, the failure and latest messages), `DBTABLESKETCH_INSTALL_METHOD=docker` in the image, the CHANGELOG line and the pull request ready (SV-08.1, SV-08.2 page half, SV-08.6) |

## Status

- [x] Plan drafted 2026-12-16.
- [x] Part 1 Offer rules (SV-08.5), 2026-12-16
- [x] Part 2 GitHub release source (SV-08.3, SV-08.7), 2026-12-16
- [x] Part 3 Check service and API (SV-08.2, SV-08.3, SV-08.7, SV-08.8), 2026-12-16
- [x] Part 4 Daily check (SV-08.4), 2026-12-16
- [ ] Part 5 Updates section and ready (SV-08.1, SV-08.2, SV-08.6): code and tests done and their CI passes; not ticked because flakes keep `passed` red, so the pull request is not ready yet (see Handoff)

## Decisions

- D1 (2026-12-16, adviser): the update check is a server feature folder, `features/update_check/`, next to `features/instance/` (which keeps the `update_check` setting and its validation); the routes stay under `/api/instance/` as SV-08.3 names them.
- D2 (2026-12-16, adviser): the server learns its channel at build time from `DBTABLESKETCH_CHANNEL` (`option_env!`, `dev` when unset), the same value as the app's `PUBLIC_APP_CHANNEL`: the `Dockerfile` passes its `APP_CHANNEL` build argument to the cargo build (docker-image D8), and DR-05's `release.yml` will pass it for the binaries. Reason: pull requests and `develop` build with the repository's version (docker-image D3), so the version alone cannot tell a release build from a development one. `dev` (and `edge`) never ask GitHub (SV-08.5).
- D3 (2026-12-16, adviser): the server's request is tested in Rust only, through the `ReleaseSource` fake and the fake clock; the page's Playwright tests route the app's own `/api/instance/update-check` answers with `page.route`, since a browser route cannot see the server's outgoing request and no test may reach GitHub. No hidden setting points the server at another URL.
- D4 (2026-12-16, adviser): the check's state (the last result, its time, the last failure's time) lives in memory in the service, not in the database: a restart forgets it, and the `daily` mode checks again soon after start anyway (SV-08.4). Part 3 may store it if a criterion needs it across restarts and records why.
- D5 (2026-12-16, part 1): release versions are parsed by hand (`ReleaseVersion: FromStr`, digits only, optional leading `v`), no version crate. GitHub tags are `v<version>` (`scripts/release/release-decisions.ts:29`). A running build whose own version does not parse is treated like a development build: `should_ask_github` is false and `offer_for` answers `DevelopmentBuild`, since it could not compare an answer.

- D6 (2026-12-16, part 2): the HTTPS client is `hyper-util` (`client-legacy`) with `hyper-rustls` (`http1`, `native-tokio`, `ring`, `tls12`, no defaults) on the `hyper` that `axum` already brings, plus `rustls` (`ring`, `std`, `tls12`) to name the provider: 30 new `Cargo.lock` entries, against 48 for `reqwest` 0.13 with `rustls-no-provider` (which also pulls `rustls-platform-verifier` and `webpki-root-certs`). TLS provider `ring`; CA roots from the system through `rustls-native-certs` (the distroless cc image has `/etc/ssl/certs`; macOS and Windows use their stores). No `aws-lc-rs`, no `webpki-roots`; `crate-licenses.ts` passes unchanged (257 crates). rustls 0.23.48 marks `ring::default_provider` deprecated (no post-quantum key exchange); the adapter calls it under one `#[allow(deprecated)]` with the reason, since the license rule rules out aws-lc-rs and the data is public. When the system has no CA roots the adapter logs once at construction and every fetch is `Unreachable`.
- D7 (2026-12-16, part 2): the timeout test uses `GithubReleases::with_request_timeout(base_url, user_agent, timeout)` with 300 ms (`new` passes `REQUEST_TIMEOUT`), not `tokio::time::pause`, which would advance time while real sockets wait. The closed port test uses `new` (10 s): Windows retries a refused connection for about 2 seconds, so 300 ms gave `TimedOut` there (CI on `c329d778`). A draft's `null` `published_at` maps to the Unix epoch and the release stays in the list with `is_draft` true (the offer rules skip it); a release without `tag_name` or `html_url`, or with a `published_at` that is not RFC 3339, is skipped. The answer is read up to 4 MiB (`InvalidAnswer` above). `https_or_http` lets tests use a plain HTTP listener; `main` gives `GITHUB_API_URL`. The recording fake lives in `tests/common/mod.rs` (`RecordingReleaseSource`, `published_release`), since part 3's API tests are integration tests there.
- D8 (2026-12-16, part 3): `AppState::with_database` gives the real ports by default: the GitHub adapter from one `LazyLock` per process (building it reads the system's CA roots, and several tests build the state for every request), `running_build()` and `InstallMethod::Binary`; `main` only adds `with_install_method` from `DBTABLESKETCH_INSTALL_METHOD` (read from the environment once at start, not a settings entry: the image sets it, admins do not). Rust tests are `dev` builds, so a state that keeps the default never asks GitHub. `POST` in `off` mode answers 200 with `result: null` (no 409). `GET` on a development build in `manual` or `daily` answers `development_build`. `check_if_due` asks only in `daily` mode (otherwise it answers the last result), so the SV-08.7 test sets `daily`. The service holds a `tokio` lock during the request, so two clicks at once make one request.
- D9 (2026-12-16, part 4): the daily check waits through a `CheckTimer` port (`TokioCheckTimer` calls `tokio::time::sleep`; tests use `ClockAdvancingTimer`, which moves the `FixedClock` on by each wait and never sleeps), on a one-hour beat (`DAILY_CHECK_BEAT`); the 24-hour limit stays in `check_if_due`. `main` aborts the task right after `serve` returns, before the database closes; only `serve` starts it. The tests set the mode through the `InstanceSettingsRepository` port, not the admin `PUT`, since no user is needed.

## Handoff

- Done: part 5. App: `server-api/update-check-client.ts` (`UpdateCheckClient.readStatus`/`checkNow`, `updateCheckStatusOf`; an unknown kind reads as `null`, channel as `dev`, install method as `binary`, and a release `url` that is not `https:` reads as empty, so no link shows), `features/settings/update-check-text.ts` (`upgradeCommand`, `DOCKER_IMAGE`, `describeCheckTime`, `describeReleaseDate`), `features/settings/updates-section.svelte` (renders props; notes in a `<pre>` by text interpolation), `messages.settingsPages` strings (the ones with values are functions, as in the rest of `en.ts`). `/settings/instance`: the Off, Manual, Daily radio group joins Save (`update_check`, its field error under the group), and the Updates card (its own card after Instance, as `/settings/account` stacks its sections; the page owns the card and heading so a failed status read shows "Could not load the update check." in it) loads after the settings and after every save. In `off` mode the section shows only the version line even if a result came. Image: `DBTABLESKETCH_INSTALL_METHOD=docker` in the `ENV` block, an `SV-08.6` check in `docker-image-checks.ts` and its test. CHANGELOG line under Unreleased, Added. Tests: Vitest `update-check-client.test.ts` (SV-08.6, SV-08.8) and `update-check-text.test.ts` (SV-08.6, SV-08.7); Playwright `tests/server/settings-updates.spec.ts` (SV-08.1, SV-08.2, SV-08.5, three SV-08.6 cases plus axe with an offer, SV-08.7, SV-08.8; `timezoneId: "UTC"`), and the SV-05.1 test now expects the three radios with Off checked. `signInPage`, `signUpMemberInPage`, `member` and `openInstanceSettings` moved from `settings-pages.spec.ts` into `account-steps.ts`. Local: Vitest, `bun test scripts/ci/docker-image-checks.test.ts`, `no-em-dash.ts`, format and lint pass; `bun run check`'s typecheck fails only on the gitignored WASM modules this worktree never built (`wasm-modules/core/core.js`, `import/import.js`), nothing from this part. No Rust changed, so no cargo run.
- CI on `f64b9218`: 35 of 38 runs passed (`server e2e` with every SV-08 page test, `performance`, `docker image`, CodeQL and both PostgreSQL jobs included); `rust (macos-latest)` waited 15 minutes for a runner and was cancelled with no step run, in the run and in its one re-run, so the aggregate `passed` failed and `acceptance` was skipped. No Rust file changed in this part.
- CI on `606531ba` (only this README changed): 34 of 38 passed. `rust (macos-latest)` again got no runner (third and fourth attempt), and `performance` failed in the run and in its one re-run on the same known flakes, PF-01.5 at 2,000 tables (frame and long-task budgets) and PF-03.1 (the 1 MB import in about 1150 ms against 1000 ms); `performance` passed on `f64b9218` with the same app code.
- Left: re-run the flaky jobs (`gh run rerun <run> --failed`) until every check on the head commit passes, then `gh pr ready 781` (the title `feat:[#270] the update check` and the description are already set); then the adviser's checks, merge and fold. The head commit after this one is this README only.
- Decisions: none new; the Code's section wrapper moved to the page (above) and the release URL check were small fixes kept within the Code's names.
- Files: `apps/web/src/lib/{server-api/update-check-client.ts, server-api/update-check-client.test.ts, features/settings/update-check-text.ts, features/settings/update-check-text.test.ts, features/settings/updates-section.svelte, i18n/en.ts}`, `apps/web/src/routes/settings/instance/+page.svelte`, `apps/web/tests/server/{settings-updates.spec.ts, settings-pages.spec.ts, account-steps.ts}`, `Dockerfile`, `scripts/ci/docker-image-checks{,.test}.ts`, `CHANGELOG.md`, this README.
- Open questions: none.
