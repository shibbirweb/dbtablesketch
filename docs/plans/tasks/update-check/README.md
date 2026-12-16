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
- [ ] Part 2 GitHub release source (SV-08.3, SV-08.7)
- [ ] Part 3 Check service and API (SV-08.2, SV-08.3, SV-08.7, SV-08.8)
- [ ] Part 4 Daily check (SV-08.4)
- [ ] Part 5 Updates section and ready (SV-08.1, SV-08.2, SV-08.6)

## Decisions

- D1 (2026-12-16, adviser): the update check is a server feature folder, `features/update_check/`, next to `features/instance/` (which keeps the `update_check` setting and its validation); the routes stay under `/api/instance/` as SV-08.3 names them.
- D2 (2026-12-16, adviser): the server learns its channel at build time from `DBTABLESKETCH_CHANNEL` (`option_env!`, `dev` when unset), the same value as the app's `PUBLIC_APP_CHANNEL`: the `Dockerfile` passes its `APP_CHANNEL` build argument to the cargo build (docker-image D8), and DR-05's `release.yml` will pass it for the binaries. Reason: pull requests and `develop` build with the repository's version (docker-image D3), so the version alone cannot tell a release build from a development one. `dev` (and `edge`) never ask GitHub (SV-08.5).
- D3 (2026-12-16, adviser): the server's request is tested in Rust only, through the `ReleaseSource` fake and the fake clock; the page's Playwright tests route the app's own `/api/instance/update-check` answers with `page.route`, since a browser route cannot see the server's outgoing request and no test may reach GitHub. No hidden setting points the server at another URL.
- D4 (2026-12-16, adviser): the check's state (the last result, its time, the last failure's time) lives in memory in the service, not in the database: a restart forgets it, and the `daily` mode checks again soon after start anyway (SV-08.4). Part 3 may store it if a criterion needs it across restarts and records why.
- D5 (2026-12-16, part 1): release versions are parsed by hand (`ReleaseVersion: FromStr`, digits only, optional leading `v`), no version crate. GitHub tags are `v<version>` (`scripts/release/release-decisions.ts:29`). A running build whose own version does not parse is treated like a development build: `should_ask_github` is false and `offer_for` answers `DevelopmentBuild`, since it could not compare an answer.

## Handoff

- Done: part 1. `features/update_check/` with `build.rs` (`BuildChannel { Stable, Beta, Dev }` with `from_build_value` and `name`, `RunningBuild { version: Option<ReleaseVersion>, channel }`, `running_build()` from `CARGO_PKG_VERSION` and `option_env!("DBTABLESKETCH_CHANNEL")`) and `offer.rs` (`ReleaseVersion` with `Ord`, `Display` without the `v`, `FromStr` erroring `NotAReleaseVersion`; `PublishedRelease { version_tag, is_draft, published_at, notes, url }`; `OfferedRelease { version, published_at, notes, url }`; `UpdateOffer { NewerRelease(OfferedRelease), Latest, DevelopmentBuild }`; `offer_for(&RunningBuild, &[PublishedRelease])`; `should_ask_github(&RunningBuild)`). 13 unit tests, 12 marked `// AC: SV-08.5`. The `Dockerfile`'s cargo build step sets `DBTABLESKETCH_CHANNEL="$APP_CHANNEL"`. Local: fmt, clippy, `cargo test -p dbtablesketch-server`, `crate-licenses.ts` and the Docker script tests pass; `bun run check` fails locally only on the unbuilt WASM modules in this new worktree (no app code changed).
- Left: parts 2 to 5; part 2 next (the `ReleaseSource` port maps GitHub's JSON into `PublishedRelease`: `tag_name` to `version_tag`, `draft` to `is_draft`, `published_at` parsed as RFC 3339, `body` (null as empty) to `notes`, `html_url` to `url`).
- Decisions: D5 (part 1).
- Files: `crates/dbtablesketch-server/src/features/update_check/{mod.rs, build.rs, offer.rs}`, `crates/dbtablesketch-server/src/features/mod.rs`, `Dockerfile`, this README.
- Open questions: none.
