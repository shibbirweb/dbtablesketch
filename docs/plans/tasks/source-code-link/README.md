# source-code-link The source code link (#271, SV-09)

SV-09: every source link points at the exact source of the running version, as the AGPL asks of a server: `https://github.com/shibbirweb/dbtablesketch/tree/v<version>` for a release build, `.../tree/<commit>` for any other build, or the admin's `DBTABLESKETCH_SOURCE_URL` for a modified build in server mode. Help > About shows it in both builds; in server mode the dashboard, `/login` and `/setup` show it in their footer, so a visitor who has not signed in sees it too. It covers SV-09.1 to SV-09.3 in `docs/plans/acceptance/07-platform.md`.

`docs/plans/11-ui-architecture.md` (Editor layout, Help > About), `docs/plans/08-releases.md` (In-app version and update check) and decision D1 (AGPL-3.0) in `04-decisions.md` set the shape. It builds on `docs/plans/archive/update-check/` (the server's `running_build()`, its channel from `DBTABLESKETCH_CHANNEL`, D2) and `docs/plans/archive/docker-image/` (the `Dockerfile`'s `REVISION` build argument).

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue source-code-link part N from docs/plans/tasks/source-code-link/README.md.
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
| Worktree | `worktrees/source-code-link` (the only feature worktree) | 2026-12-17 |
| Branch | `feat/source-code-link` from `origin/develop` at `714d337b`; each part pulls it first | 2026-12-17 |
| Commits | `<type>:[#271] summary` | 2026-12-17 |
| Pull request | #795 (draft; part 3 marks it ready) | 2026-12-17 |
| CI | every part | 2026-12-17 |
| Issues | #271 (SV-09); part sub-issues #792 to #794 (label `part`) | 2026-12-17 |
| Criteria | SV-09.1 to SV-09.3 (tests name them; the adviser ticks them at the fold) | 2026-12-17 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/source-code-link`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1, RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled. A part that adds or renames a CI job says so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- One rule, two places (D1): the app computes the link for the static build from its build values, the server computes it for server mode and answers it in `GET /api/instance/public` as `source_url`; both follow the same three cases and are tested with the same cases.
- Dependencies: none new. Rust tests name criteria with `// AC: <ID>` above `#[test]` or `#[tokio::test]` (never inside the body); Vitest and Playwright tests name them in the title.
- Playwright: static build tests in `apps/web/tests/e2e/<area>-<feature>.spec.ts`, server tests in `apps/web/tests/server/<area>-<feature>.spec.ts` (each on its own fresh server, `server-fixture.ts`). Never run Playwright locally; CI runs them.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-server --locked`, then `cargo clean`. App: the changed package's Vitest and `bun run check`.
- No user-visible change until part 3, which adds the `CHANGELOG.md` line. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/source-code-link/`.

## Shared result files

- `apps/web/src/lib/app-info.ts` and `apps/web/src/lib/source-code-link.ts` (the app's rule).
- `crates/dbtablesketch-server/src/features/instance/` (`source_url` in the public answer) and `src/config.rs` (the `DBTABLESKETCH_SOURCE_URL` setting).
- `apps/web/src/lib/features/canvas-ui/about-dialog.svelte`, `apps/web/src/routes/+page.svelte`, `/login`, `/setup` and a shared footer component.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-link-rules.md` | opus | #792 | The build's commit reaches both builds (`__APP_COMMIT__`, `DBTABLESKETCH_COMMIT`, the `Dockerfile`, the Pages workflow) and the rule in TypeScript and Rust with the same unit cases: stable, beta, development, unknown commit (SV-09.1) |
| 2 | `part-02-server-source-url.md` | opus | #793 | The `DBTABLESKETCH_SOURCE_URL` setting (an `http` or `https` URL, exit 2 on a bad one) and `source_url` in `GET /api/instance/public`, the setting winning over the computed link (SV-09.3 server half) |
| 3 | `part-03-pages-and-ready.md` | opus | #794 | Help > About with the exact link in both builds, a source footer on the server dashboard, `/login` and `/setup` reading `source_url`, Playwright on both builds, the CHANGELOG line and the pull request ready (SV-09.2, SV-09.3 page half) |

## Status

- [x] Plan drafted 2026-12-17.
- [x] Part 1 Link rules (SV-09.1), 2026-12-17
- [ ] Part 2 Server source URL (SV-09.3): code and tests done 2026-12-17; waiting for the Docker Hub jobs (see Handoff, CI)
- [ ] Part 3 Pages and ready (SV-09.2, SV-09.3)

## Decisions

- D1 (2026-12-17, adviser): server mode takes its link from the server (`source_url` in `GET /api/instance/public`, always answered: the setting when set, else the computed link), since only the server knows `DBTABLESKETCH_SOURCE_URL`; the static build computes its own from `__APP_VERSION__`, `__APP_CHANNEL__` and `__APP_COMMIT__`. Reason: one source of truth per build, and the signed-out pages already read the public answer.
- D2 (2026-12-17, adviser): a release build is one built from its release tag's own commit: both builds take two build values, the commit (`PUBLIC_APP_COMMIT` and `DBTABLESKETCH_COMMIT`, the full 40-character hash) and the release tag (`PUBLIC_APP_RELEASE_TAG` and `DBTABLESKETCH_RELEASE_TAG`, set only when the build's commit carries `v<version>`). The link is `tree/v<version>` when the channel is `stable` or `beta` and the release tag equals `v<version>`; else `tree/<commit>`; with no valid commit (a local build outside git, the `Dockerfile`'s `unknown`), the repository root. The app's build fills both from git when unset (`git rev-parse HEAD`, `git tag --points-at HEAD`); the image build has no `.git`, so the `Dockerfile` passes its `REVISION` argument (moved into the build stage) and a new `RELEASE_TAG` argument that only `docker.yml`'s release jobs set. Reason: GitHub Pages builds every `develop` push on the `beta` channel (`website.yml`, `is_deploy`), so the channel alone would point a later commit at an older tag.

## Handoff

- Done: parts 1 and 2. Part 1: the rule in both languages with the same cases (`sourceCodeLinkFor` in `apps/web/src/lib/source-code-link.ts`, `RunningBuild::source_code_link()` in `crates/dbtablesketch-server/src/features/update_check/build.rs`); `app-info.ts` exports `sourceCodeUrl`, so Help > About and the start page already link the exact source in the static build. The build values: `__APP_COMMIT__` and `__APP_RELEASE_TAG__` (`vite.config.ts`, from `PUBLIC_APP_COMMIT`, `PUBLIC_APP_RELEASE_TAG` or git), `DBTABLESKETCH_COMMIT` and `DBTABLESKETCH_RELEASE_TAG` for the server (`Dockerfile` `REVISION` and `RELEASE_TAG` arguments, set by `docker.yml`'s release jobs).
- Part 2: `SOURCE_URL_SETTING` in `src/config.rs` (`--source-url`, `DBTABLESKETCH_SOURCE_URL`, `source_url` in the file, after `public_url` in every list), parsed by `parse_web_address` (the old `parse_public_url`, now shared: `http://` or `https://` with a host, trailing `/` dropped) into `Settings::source_url`; documented in `config.example.toml`. `AppState::source_url` with `with_source_url` (set in `main.rs` `run`) and `AppState::source_link()`: the setting, else `running_build.source_code_link()` (D1). `GET /api/instance/public` answers `{ sign_up_open, source_url }` (`PublicInstanceBody` in `dto.rs`; `read_public_instance` also takes `State<AppState>`). `source_url` is always a string.
- Tests: `tests/settings.rs` three `// AC: SV-09.3` tests (each source, command line first; bad values `ftp://...`, `git.example.com/fork`, `https://` refused naming the setting; the binary exits 2 on `--source-url ftp://...`); `tests/source_url.rs` (new) the setting answered as `source_url`, and without it `tree/v0.2.0` for a release build and `tree/<commit>` for a commit-only build; `tests/sign_up.rs` SV-05.7 now expects `source_url` (the state's own build link) and is renamed `..._holds_only_what_signed_out_pages_need`. Every `Settings { .. }` and `AppState { .. }` literal in the tests has `source_url: None`.
- Local checks: fmt, clippy (`-D warnings`) and `cargo test -p dbtablesketch-server --locked` passed, then `cargo clean`. No app change in this part.
- CI: the first push (`1aa58084`) failed `server e2e`: SV-05.5 in `apps/web/tests/server/settings-pages.spec.ts` compared the whole public answer; it now also expects `source_url: expect.any(String)` (part 3 tests the exact link). On `2729853c` every check this part touches passed (`rust` ubuntu and windows with the SV-09.3 tests, `server e2e`, the `e2e` shards, `js`, CodeQL). Still failing, on every branch at the time (`feat/release-build` too): the four `sql` jobs, `server tests (PostgreSQL 15)` and the `docker` jobs, which cannot pull from Docker Hub (`incorrect username or password`, `429 Too Many Requests`, `too many failed login attempts`); `rust (macos-latest)` was cancelled waiting for a runner (a listed flake). Not re-run yet, since more failed logins extend Docker Hub's block. Left: once Docker Hub answers again, `gh run rerun <run> --failed` on the head commit's CI and Docker runs, then tick part 2.
- Left: part 3. It reads `source_url` from `GET /api/instance/public` (the app's auth client reads that answer today, `apps/web/src/lib/server-api/auth-client.ts`, only `sign_up_open`) for the server dashboard, `/login` and `/setup` footer and server mode's Help > About, adds the Playwright tests on both builds (a server test can start the server with `DBTABLESKETCH_SOURCE_URL` to see the setting win), the CHANGELOG line and marks #795 ready.
- For DR-05 (`feat/release-build`): the release binaries' build must set `DBTABLESKETCH_COMMIT` (the full commit hash) and `DBTABLESKETCH_RELEASE_TAG` (`v<version>`) on the cargo build, and `PUBLIC_APP_COMMIT` and `PUBLIC_APP_RELEASE_TAG` on `build:server` (or leave the two `PUBLIC_` ones unset with a full-history checkout, so git fills them).
- Notes: `docker.yml`'s release jobs also run as unpublished dry runs, where `RELEASE_TAG` names a tag that may not exist yet; those images are never published. The pull request image's `REVISION` is `github.sha`, the pull request's merge commit.
- Decisions: D1, D2; none new.
- Files (part 2): `crates/dbtablesketch-server/src/config.rs`, `config.example.toml`, `src/state.rs`, `src/main.rs`, `src/features/instance/{dto.rs, handlers.rs}`, `tests/settings.rs`, `tests/source_url.rs`, `tests/sign_up.rs`, `tests/common/{mod.rs, test_database.rs}`, `tests/migrations.rs`, `tests/first_run.rs`, `apps/web/tests/server/settings-pages.spec.ts`.
- Open questions: none.
