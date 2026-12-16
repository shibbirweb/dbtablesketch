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
- [x] Part 2 Server source URL (SV-09.3), 2026-12-17 (checked by the adviser: the Docker Hub jobs pass since the registry came back)
- [ ] Part 3 Pages and ready (SV-09.2, SV-09.3): code and tests done 2026-12-17; `performance` fails on every part 3 commit (see Handoff, Left)

## Decisions

- D1 (2026-12-17, adviser): server mode takes its link from the server (`source_url` in `GET /api/instance/public`, always answered: the setting when set, else the computed link), since only the server knows `DBTABLESKETCH_SOURCE_URL`; the static build computes its own from `__APP_VERSION__`, `__APP_CHANNEL__` and `__APP_COMMIT__`. Reason: one source of truth per build, and the signed-out pages already read the public answer.
- D2 (2026-12-17, adviser): a release build is one built from its release tag's own commit: both builds take two build values, the commit (`PUBLIC_APP_COMMIT` and `DBTABLESKETCH_COMMIT`, the full 40-character hash) and the release tag (`PUBLIC_APP_RELEASE_TAG` and `DBTABLESKETCH_RELEASE_TAG`, set only when the build's commit carries `v<version>`). The link is `tree/v<version>` when the channel is `stable` or `beta` and the release tag equals `v<version>`; else `tree/<commit>`; with no valid commit (a local build outside git, the `Dockerfile`'s `unknown`), the repository root. The app's build fills both from git when unset (`git rev-parse HEAD`, `git tag --points-at HEAD`); the image build has no `.git`, so the `Dockerfile` passes its `REVISION` argument (moved into the build stage) and a new `RELEASE_TAG` argument that only `docker.yml`'s release jobs set. Reason: GitHub Pages builds every `develop` push on the `beta` channel (`website.yml`, `is_deploy`), so the channel alone would point a later commit at an older tag.

## Handoff

- Done: parts 1 and 2 (see their files and commits; part 2 is unticked only for the Docker Hub jobs, below). Part 3's code and tests, pushed and waiting for CI.
- Part 3, the shared link: `apps/web/src/lib/features/source-code/source-link.svelte.ts` (the plan's `features/shell/` or `features/source-code/`; this took `source-code/`): class `SourceLink` with a `$state` field `url` (the build's `sourceCodeUrl` first) and `askServer()` (once per instance; a failed answer or `sourceUrl: null` keeps the build's link), and one module-level instance `sourceLink` (changed from context on 2026-12-17 while chasing `performance`): in server mode its reader loads `auth-client.ts` and `i18n/en.ts` with a dynamic `import()`, in the static build it is `null`, so the static build carries no auth client. `routes/+layout.svelte` calls `sourceLink.askServer()` in `onMount` only when `isServerMode`. Help > About and the dashboard header link `isServerMode ? sourceLink.url : sourceCodeUrl`, so the static editor reads a plain constant.
- `auth-client.ts`: `PublicInstance` is `{ isSignUpOpen, sourceUrl }`, `sourceUrl` the answer's `source_url` when it is a string starting with `http://` or `https://`, else `null`.
- Footer: `features/source-code/source-code-footer.svelte` (`<footer data-testid="source-code-footer">`, an optional `children` snippet before the link, the link with `target="_blank" rel="external noopener"`). `features/accounts/account-page-frame.svelte` renders it under the card, so `/setup`, `/login` and `/sign-up` show it (in both builds; only server mode serves those pages). The dashboard (`routes/+page.svelte`) renders it in server mode in place of its tagline footer (the tagline is its child).
- `ci.yml`: `DBTABLESKETCH_COMMIT: ${{ github.sha }}` on the `server e2e` job's debug server build, so the server's link and the app build's (git) name the same commit. No CI job added or renamed.
- Tests: `auth-client.test.ts` two `SV-09.3` tests (the link read; non-web values read as `null`); `source-link.svelte.test.ts` three (static keeps its link, server asked once, failure keeps the build link; it mocks `#lib/app-info.ts`, whose build globals Vitest does not define); `tests/e2e/help-about.spec.ts` PG-10.3 renamed to `PG-10.3 SV-09.2 ...` (both canvases, `tree/<40 hex>`); new `tests/server/source-code-link.spec.ts`: two `SV-09.2` tests (setup and login footers signed out; About and dashboard header and footer signed in, each `href` equal to `source_url` and matching `tree/<40 hex>`) and one `SV-09.3` test with `DBTABLESKETCH_SOURCE_URL=https://git.example.com/fork`.
- Local checks: the two changed Vitest files pass; format and lint pass; the web typecheck reports only the two missing `wasm-modules` imports and the full web Vitest suite fails only in the core tests, both because this worktree has no local WebAssembly build (CI downloads it).
- CHANGELOG: one line under Unreleased, Added.
- CI on `2103a132`: `server e2e` failed two of the new tests (the dashboard heading locator matched the `h1` and the list's `sr-only` `h2`; fixed with `level: 1`, and the dashboard is now checked before a diagram opens, since entering it reopens the last diagram, PG-08.9); `performance` failed only PF-01.5 and PF-03.1 (listed flakes); every other check passed except the Docker Hub jobs (`sql`, `server tests (PostgreSQL 15)`, `docker`: still `incorrect username or password` on pull) and `rust (macos-latest)` still waiting for a runner.
- CI on `6e1ceb44` (the code's last commit): `server e2e` passed with the three SV-09 tests, the `e2e` shards (both canvases' `PG-10.3 SV-09.2` About test), `js`, `rust` ubuntu and windows, CodeQL and the website jobs passed. Not passing: `performance` failed PF-01.5 (2,000 tables, lasso and presenting) and PF-03.1 (1 MB import) on the first run and on the one allowed re-run (`gh run rerun 49907453964 --failed`), with `passed` failing after it. The same three failed on `develop` at this branch's base `714d337b` (run 49885184175) and passed on `4b95acc3` (run 49889340914), which differs only in plan docs, so it is runner variance, not this part's change (the static build's canvas path is unchanged; `SourceLink.askServer()` returns at once without a server). `docker image`, `docker release` and `docker passed` still fail pulling from Docker Hub (`toomanyrequests: too many failed login attempts`); not re-run, to let the block expire. `rust (macos-latest)` waits for a runner. This README commit touches only docs, so its own CI skips those jobs: judge them on `6e1ceb44`.
- Pull request #795: description written (`gh pr edit 795 --body-file`, what it does, D1, D2, plain bullet test plan, no "Closes #271"); still a draft.
- Left: part 3 is not done (adviser, 2026-12-17). `performance` fails on every part 3 commit (2103a132, 6e1ceb44, e4f7b577: six runs, PF-01.5 at 2,000 tables lasso and presenting, 3 frames over against 1, and PF-03.1 at about 1145 ms), while in the same hour every other branch's `performance` passed (feat/delete-account 8faab527 and c21c198d, feat/release-build 78445f7a and 7157ff1c) and so did this branch's own e243204b just before part 3. So part 3's app change costs the canvas or the import something; not a flake. Find and fix it, then make `performance` pass on the head commit without raising any budget. Suspects, in order: the root layout (`routes/+layout.svelte`) now imports `#lib/i18n/en.ts` and `auth-client.ts` and builds a `SourceLink` for every page, which can change the app's chunks and what the editor loads (compare `bun run build` chunk lists, and `scripts/ci` bundle size output, before and after); the shared `$state` read inside `about-dialog.svelte`, which both canvases mount; `+page.svelte`'s change. Keep the static build's link a plain constant (no state, no context) and do the server-only work behind `isServerMode` with a dynamic `import()` of the auth client, so the static editor carries nothing new. Playwright never runs locally: push each attempt and read the `performance` job (`gh run view <run> --log-failed`). When it passes: tick part 3, `gh pr ready 795`.
- Part 3 session, 2026-12-17, attempt 1: the static build's link made a plain constant and the auth client a server-only dynamic import (above). Found while comparing: the `feat/delete-account` runs named under Left (8faab527, c21c198d) did not measure (`No canvas changes, nothing to measure.`), and `feat/release-build` 78445f7a passed PF-03.1 at 976 ms against the 1000 ms budget, while this branch's part 1 run b3428689 measured 727 ms: the runners vary by about 40%. CI on its commit b989b530: `performance` passed with margin (PF-03.1 732 ms, the 2,000-table lasso and presenting runs at 0 long tasks), as did every other check (the e2e shards, `server e2e`, the Docker jobs, `rust (macos-latest)`, CodeQL, the website) except `acceptance`: part 2's `tests/source_url.rs` was in neither list of `scripts/ci/server-tests-on-both-databases.ts` (earlier runs never reached `acceptance`). Added to `otherTestFiles` (it uses only `fixture_state` fakes); CI on that commit: see the next line.
- For DR-05 (`feat/release-build`): the release binaries' build must set `DBTABLESKETCH_COMMIT` (the full commit hash) and `DBTABLESKETCH_RELEASE_TAG` (`v<version>`) on the cargo build, and `PUBLIC_APP_COMMIT` and `PUBLIC_APP_RELEASE_TAG` on `build:server` (or leave the two `PUBLIC_` ones unset with a full-history checkout, so git fills them).
- Decisions: D1, D2; none new.
- Files: part 3: `apps/web/src/lib/server-api/auth-client.ts` and its test, `apps/web/src/lib/features/source-code/{source-link.svelte.ts, source-link.svelte.test.ts, source-code-footer.svelte}`, `apps/web/src/lib/features/accounts/account-page-frame.svelte`, `apps/web/src/lib/features/canvas-ui/about-dialog.svelte`, `apps/web/src/routes/{+layout.svelte, +page.svelte}`, `apps/web/tests/e2e/help-about.spec.ts`, `apps/web/tests/server/source-code-link.spec.ts`, `.github/workflows/ci.yml`, `CHANGELOG.md`.
- Open questions: none.
