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
- [ ] Part 3 Pages and ready (SV-09.2, SV-09.3): code and tests pushed 2026-12-17; waiting for CI on the head commit

## Decisions

- D1 (2026-12-17, adviser): server mode takes its link from the server (`source_url` in `GET /api/instance/public`, always answered: the setting when set, else the computed link), since only the server knows `DBTABLESKETCH_SOURCE_URL`; the static build computes its own from `__APP_VERSION__`, `__APP_CHANNEL__` and `__APP_COMMIT__`. Reason: one source of truth per build, and the signed-out pages already read the public answer.
- D2 (2026-12-17, adviser): a release build is one built from its release tag's own commit: both builds take two build values, the commit (`PUBLIC_APP_COMMIT` and `DBTABLESKETCH_COMMIT`, the full 40-character hash) and the release tag (`PUBLIC_APP_RELEASE_TAG` and `DBTABLESKETCH_RELEASE_TAG`, set only when the build's commit carries `v<version>`). The link is `tree/v<version>` when the channel is `stable` or `beta` and the release tag equals `v<version>`; else `tree/<commit>`; with no valid commit (a local build outside git, the `Dockerfile`'s `unknown`), the repository root. The app's build fills both from git when unset (`git rev-parse HEAD`, `git tag --points-at HEAD`); the image build has no `.git`, so the `Dockerfile` passes its `REVISION` argument (moved into the build stage) and a new `RELEASE_TAG` argument that only `docker.yml`'s release jobs set. Reason: GitHub Pages builds every `develop` push on the `beta` channel (`website.yml`, `is_deploy`), so the channel alone would point a later commit at an older tag.

## Handoff

- Done: parts 1 and 2 (see their files and commits; part 2 is unticked only for the Docker Hub jobs, below). Part 3's code and tests, pushed and waiting for CI.
- Part 3, the shared link: `apps/web/src/lib/features/source-code/source-link.svelte.ts` (the plan's `features/shell/` or `features/source-code/`; this took `source-code/`): class `SourceLink` with a `$state` field `url` (the build's `sourceCodeUrl` first) and `askServer()` (once per instance; a failed answer or `sourceUrl: null` keeps the build's link), `provideSourceLink` / `useSourceLink` through context. `routes/+layout.svelte` provides one instance (server mode reads `new AuthClient(...).publicInstance()`, the static build passes `null`) and calls `askServer()` in `onMount`. Context, not a module-level instance: every reader (dashboard, account pages, About in both editors) is under the root layout.
- `auth-client.ts`: `PublicInstance` is `{ isSignUpOpen, sourceUrl }`, `sourceUrl` the answer's `source_url` when it is a string starting with `http://` or `https://`, else `null`.
- Footer: `features/source-code/source-code-footer.svelte` (`<footer data-testid="source-code-footer">`, an optional `children` snippet before the link, the link with `target="_blank" rel="external noopener"`). `features/accounts/account-page-frame.svelte` renders it under the card, so `/setup`, `/login` and `/sign-up` show it (in both builds; only server mode serves those pages). The dashboard (`routes/+page.svelte`) renders it in server mode in place of its tagline footer (the tagline is its child), and its header link and `about-dialog.svelte` read `useSourceLink().url`.
- `ci.yml`: `DBTABLESKETCH_COMMIT: ${{ github.sha }}` on the `server e2e` job's debug server build, so the server's link and the app build's (git) name the same commit. No CI job added or renamed.
- Tests: `auth-client.test.ts` two `SV-09.3` tests (the link read; non-web values read as `null`); `source-link.svelte.test.ts` three (static keeps its link, server asked once, failure keeps the build link); `tests/e2e/help-about.spec.ts` PG-10.3 renamed to `PG-10.3 SV-09.2 ...` (both canvases, `tree/<40 hex>`); new `tests/server/source-code-link.spec.ts`: two `SV-09.2` tests (setup and login footers signed out; About and dashboard header and footer signed in, each `href` equal to `source_url` and matching `tree/<40 hex>`) and one `SV-09.3` test with `DBTABLESKETCH_SOURCE_URL=https://git.example.com/fork`.
- Local checks: the two changed Vitest files pass; format and lint pass; the web typecheck reports only the two missing `wasm-modules` imports and the full web Vitest suite fails only in the core tests, both because this worktree has no local WebAssembly build (CI downloads it).
- CHANGELOG: one line under Unreleased, Added.
- CI on `2103a132`: `server e2e` failed two of the new tests (the dashboard heading locator matched the `h1` and the list's `sr-only` `h2`; fixed with `level: 1`, and the dashboard is now checked before a diagram opens, since entering it reopens the last diagram, PG-08.9); `performance` failed only PF-01.5 and PF-03.1 (listed flakes); every other check passed except the Docker Hub jobs (`sql`, `server tests (PostgreSQL 15)`, `docker`: still `incorrect username or password` on pull) and `rust (macos-latest)` still waiting for a runner.
- Left: CI on the head commit; then the pull request description (`gh pr edit 795 --body-file ...`) and `gh pr ready 795`. Part 2's Docker Hub jobs (`sql`, `server tests (PostgreSQL 15)`, `docker`) run again on this head commit; if Docker Hub still refuses pulls, the adviser decides.
- For DR-05 (`feat/release-build`): the release binaries' build must set `DBTABLESKETCH_COMMIT` (the full commit hash) and `DBTABLESKETCH_RELEASE_TAG` (`v<version>`) on the cargo build, and `PUBLIC_APP_COMMIT` and `PUBLIC_APP_RELEASE_TAG` on `build:server` (or leave the two `PUBLIC_` ones unset with a full-history checkout, so git fills them).
- Decisions: D1, D2; none new.
- Files: part 3: `apps/web/src/lib/server-api/auth-client.ts` and its test, `apps/web/src/lib/features/source-code/{source-link.svelte.ts, source-link.svelte.test.ts, source-code-footer.svelte}`, `apps/web/src/lib/features/accounts/account-page-frame.svelte`, `apps/web/src/lib/features/canvas-ui/about-dialog.svelte`, `apps/web/src/routes/{+layout.svelte, +page.svelte}`, `apps/web/tests/e2e/help-about.spec.ts`, `apps/web/tests/server/source-code-link.spec.ts`, `.github/workflows/ci.yml`, `CHANGELOG.md`.
- Open questions: none.
