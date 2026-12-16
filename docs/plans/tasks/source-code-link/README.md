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
- [ ] Part 2 Server source URL (SV-09.3)
- [ ] Part 3 Pages and ready (SV-09.2, SV-09.3)

## Decisions

- D1 (2026-12-17, adviser): server mode takes its link from the server (`source_url` in `GET /api/instance/public`, always answered: the setting when set, else the computed link), since only the server knows `DBTABLESKETCH_SOURCE_URL`; the static build computes its own from `__APP_VERSION__`, `__APP_CHANNEL__` and `__APP_COMMIT__`. Reason: one source of truth per build, and the signed-out pages already read the public answer.
- D2 (2026-12-17, adviser): a release build is one built from its release tag's own commit: both builds take two build values, the commit (`PUBLIC_APP_COMMIT` and `DBTABLESKETCH_COMMIT`, the full 40-character hash) and the release tag (`PUBLIC_APP_RELEASE_TAG` and `DBTABLESKETCH_RELEASE_TAG`, set only when the build's commit carries `v<version>`). The link is `tree/v<version>` when the channel is `stable` or `beta` and the release tag equals `v<version>`; else `tree/<commit>`; with no valid commit (a local build outside git, the `Dockerfile`'s `unknown`), the repository root. The app's build fills both from git when unset (`git rev-parse HEAD`, `git tag --points-at HEAD`); the image build has no `.git`, so the `Dockerfile` passes its `REVISION` argument (moved into the build stage) and a new `RELEASE_TAG` argument that only `docker.yml`'s release jobs set. Reason: GitHub Pages builds every `develop` push on the `beta` channel (`website.yml`, `is_deploy`), so the channel alone would point a later commit at an older tag.

## Handoff

- Done: part 1. The rule in both languages with the same cases: `sourceCodeLinkFor` and `repositoryUrl` in `apps/web/src/lib/source-code-link.ts` (6 `SV-09.1` Vitest tests in `source-code-link.test.ts`), and `RunningBuild::source_code_link()` with `REPOSITORY_URL` in `crates/dbtablesketch-server/src/features/update_check/build.rs` (7 `// AC: SV-09.1` tests). `RunningBuild` has `commit: Option<String>` (only a 40-character lowercase hash) and `release_tag: Option<String>` (only when not empty), read by `running_build()` from `DBTABLESKETCH_COMMIT` and `DBTABLESKETCH_RELEASE_TAG`; every other `RunningBuild { .. }` (`tests/common/mod.rs`, `tests/update_check_api.rs`, `source.rs`, `offer.rs`) has `commit: None, release_tag: None`. The app: `vite.config.ts` `buildSourceValues()` defines `__APP_COMMIT__` and `__APP_RELEASE_TAG__` (`PUBLIC_APP_COMMIT`, `PUBLIC_APP_RELEASE_TAG`, else git; `""` without git), declared in `app.d.ts`; `app-info.ts` exports `appCommit`, `appReleaseTag` and `sourceCodeUrl` from the rule, so Help > About and the start page already link the exact source. `Dockerfile`: build-stage `ARG REVISION=unknown` and `ARG RELEASE_TAG=` passed to `build:server` and the cargo step; `docker.yml`'s two release jobs pass `RELEASE_TAG=v<release_version>`, the pull request job passes nothing. The Pages workflow needed no change (`website.yml` checks out with `fetch-depth: 0`, so git gives the commit and tag).
- Local checks: Rust fmt, clippy and `cargo test -p dbtablesketch-server --locked` passed, then `cargo clean`. App: the new Vitest file and `editor-commands.test.ts` (which imports `app-info.ts`) passed; format and lint passed. This laptop has no `wasm-bindgen` CLI, so the WebAssembly modules were not built: the web typecheck's only two errors and the 159 failing Vitest tests are the missing `wasm-modules`, which CI builds.
- CI: the first push (`ad08c28c`) failed `e2e (app 2/3)` because PG-10.3 (`apps/web/tests/e2e/help-about.spec.ts`) expected the repository root; it now expects `tree/<40-character commit>`, since the CI build is made in git. Part 3 adds the exact-link tests. `performance` failed PF-01.5, a listed flake.
- Left: parts 2 and 3; part 2 next. Part 2 answers `running_build().source_code_link()` as `source_url` unless `DBTABLESKETCH_SOURCE_URL` is set.
- For DR-05 (`feat/release-build`): the release binaries' build must set `DBTABLESKETCH_COMMIT` (the full commit hash) and `DBTABLESKETCH_RELEASE_TAG` (`v<version>`) on the cargo build, and `PUBLIC_APP_COMMIT` and `PUBLIC_APP_RELEASE_TAG` on `build:server` (or leave the two `PUBLIC_` ones unset with a full-history checkout, so git fills them).
- Notes: `docker.yml`'s release jobs also run as unpublished dry runs (pull requests that change release files, manual runs), where `RELEASE_TAG` names a tag that may not exist yet; those images are never published. The pull request image's `REVISION` is `github.sha`, the pull request's merge commit.
- Decisions: D1, D2; none new.
- Files: `apps/web/src/lib/source-code-link.ts`, `source-code-link.test.ts`, `app-info.ts`, `app.d.ts`, `apps/web/vite.config.ts`, `crates/dbtablesketch-server/src/features/update_check/build.rs`, `offer.rs`, `source.rs`, `tests/common/mod.rs`, `tests/update_check_api.rs`, `Dockerfile`, `.github/workflows/docker.yml`.
- Open questions: none.
