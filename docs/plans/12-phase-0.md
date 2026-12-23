# 12 - Phase 0: repository setup

Status: done (W1 to W10 merged; reviewed against the repository 2026-12-10,
findings in docs/plans/archive/phase-0-review/findings.md)

Phase 0 builds the foundation every later phase stands on: the repository
and its rules, the Bun and Cargo workspaces, CI with required checks, the
version script and changelog, the acceptance check, the core protocol
package, empty app and UI skeletons, and the website deployed to GitHub
Pages with the app at `/app/`. No product features yet. Format follows
SendMock's Phase 0 plan.

Scope: DR-01, DR-02, DR-03, DR-06, DR-07, WS-01, CR-01 (`03-feature-scope.md`,
issues in milestone 0.1.0). The Phase 0 and Phase 1 acceptance criteria
(PLAN-04) are already written.

## Goal and done-when

**Done when:**

- `develop` is the default branch, `main` exists, and both are protected by
  rulesets that require a pull request, every check and code scanning
  results, with the merge methods from W10
- a pull request into `develop` runs CI; every job reports (no-op when its
  area did not change), each workflow's gate job passes, and nothing can
  merge with a failing check
- https://shibbir.me/dbtablesketch/ (the GitHub Pages address redirects
  there) serves the landing page (a placeholder at W9, the full site since
  D16), `/docs/` serves the docs from `docs/wiki/`, and `/app/` serves the
  app shell (theme toggle, version), deployed by `website.yml` from
  `develop`; reloading a deep app link opens the app
- `bun scripts/version.ts check` passes in CI and `next minor` prints
  `0.1.0-beta.1` (the first beta is made with `bump: minor`,
  `08-releases.md`)
- `bun scripts/acceptance.ts` runs in CI and every Phase 0 criterion has a
  passing automated test that names it
- `PROGRESS.md` shows Phase 0 complete

The first published beta, `0.1.0-beta.1`, belongs to the end of Phase 1,
since it is the first version with something to use.

## Before it starts (W0)

| Item | Needed by | Plan |
| --- | --- | --- |
| Phase 0 and Phase 1 acceptance criteria (PLAN-04) | everything (criteria define done) | done (2026-11-29), in `docs/plans/acceptance/` |
| Tool versions | W2 | pin the newest stable Rust in `rust-toolchain.toml`, Bun in `package.json` `packageManager`, and exact npm versions in `bun.lock`. Bun does not enforce `packageManager` itself, so CI installs Bun from it (`oven-sh/setup-bun` with `bun-version-file: package.json`, verify) |
| Formatting and lint tools | W2, W3 | Rust: `rustfmt`, `clippy` with warnings as errors. TypeScript and Svelte: Prettier (with `prettier-plugin-svelte`), ESLint (with `eslint-plugin-svelte`), `svelte-check` |
| Owner steps on GitHub | W1, W9, W10 | Settings > Pages > Source: GitHub Actions; allow GitHub Actions to create and approve pull requests; turn on Dependabot security updates (still off on 2026-12-10, #513); merge settings (W10); register `dbtablesketch.com` (optional, later; the site uses `shibbir.me/dbtablesketch/` meanwhile). Already done: Discussions, private vulnerability reporting, topics |

## Runtimes

Bun is the only package manager and the runner for our scripts (D18), and
the tooling runs on the Bun runtime too: the package scripts call
`bunx --bun prettier`, `bunx --bun eslint` and `bunx --bun tsc`, so they
never depend on whatever Node a machine has (decided in W2, after a local
Node 16 broke ESLint 10).

Node is kept only for tools that do not support the Bun runtime:
Playwright (W8), and Lighthouse, through Playwright (WS-10.3). Vitest runs
on the Bun runtime (`bunx --bun vitest`, checked
in W7), so it needs no Node. The
version is pinned in `.nvmrc` (Node 26.13.1, the latest stable and LTS
release at W2), used locally through nvm (`nvm use`) and in CI through
`actions/setup-node` with `node-version-file: .nvmrc`. Those tools are still
installed and started through Bun (`bun install`, `bunx playwright test`).

## Workstreams and order

```
W0 criteria ──> W1 repo ──> W2 workspaces ──┬─> W3 CI ──────────────┐
                                            ├─> W4 version script ──┤
                                            ├─> W5 acceptance check ┤
                                            ├─> W6 roadmap checks ──┤
                                            ├─> W7 core protocol ───┤
                                            └─> W8 app and UI ──> W9 website and Pages ──> W10 rulesets
```

Each workstream is one pull request into `develop`, titled with its issue
(`chore:[#N] ...`), with its criteria ticked in the same pull request. An
issue spanning several workstreams gets "Part of #N" in the earlier pull
requests and in the last; the issue stays open until the feature is
Accepted (DR-07.4).

| Workstream | Issue | Criteria |
| --- | --- | --- |
| W1 repository and community files | DR-01 (#272) | DR-01.1, DR-01.2 |
| W2 workspaces and skeletons | DR-01 (#272) | (foundation for the rest) |
| W3 CI with gate jobs | DR-02 (#273) | DR-02.1 to DR-02.6 |
| W4 version script and changelog | DR-03 (#274) | DR-03.1 to DR-03.4 |
| W5 acceptance check | DR-06 (#277) | DR-06.1, DR-06.2 |
| W6 roadmap checks | DR-07 (#278) | DR-07.1 to DR-07.4 |
| W7 core protocol package | CR-01 (#250) | CR-01.1, CR-01.2 |
| W8 app and UI skeletons | WS-01 (#279) | (the app WS-01 serves) |
| W9 website and Pages deploy | WS-01 (#279) | WS-01.1 to WS-01.3 |
| W10 rulesets and settings | DR-01 (#272) | DR-01.3, DR-01.4 |

The first commit (W1) is the one commit made straight on `develop`, because
the branch does not exist before it; everything after goes through pull
requests.

SPIKE-01 (#305, Svelte Flow with 500, 2,000 and 5,000 tables) runs right
after W8, on a throwaway `spike/*` branch that is never merged. Its numbers
settled D11's approach and cut-offs (#363, 2026-11-30) before the Phase 1
canvas work started; the drawing below about 12% zoom is still open.

## W1: Repository and community files (DR-01)

- First commit on `develop`: plan docs, `README.md`, `LICENSE` (AGPL-3.0),
  `CHANGELOG.md`, `AGENTS.md` and `CLAUDE.md`, `.github/` community files
  and templates, `.editorconfig`, `.gitignore`, `.gitattributes`,
  `scripts/roadmap/`
- `main` created from the same commit; `develop` set as the default branch
- Labels, milestones, the project board and roadmap issues already exist
  (synced by `scripts/roadmap/sync.ts`)
- `.github/dependabot.yml`: GitHub Actions version updates weekly into
  `develop`, commit prefix with the upkeep issue number (#310). Cargo and
  Bun get security updates only: security updates are turned on in the
  repository settings (W0), and the `cargo` and `bun` entries are added
  once their manifests exist with `open-pull-requests-limit: 0`, which
  stops version updates but still applies our prefix, labels and target
  branch to security pull requests (the `bun` entry is accepted; its
  security pull requests wait for Dependabot security updates to be turned
  on, #513)
- Discussions on, with the default categories matching the discussion
  templates (Q&A, Ideas, Show and tell); private vulnerability reporting on
  (both done)

## W2: Workspaces and skeletons

- Root `package.json`: Bun workspaces `apps/*` and `packages/*` (`website`
  joins in W9: Bun refuses a workspace path that does not exist yet);
  scripts `format`, `format:check`, `lint`, `typecheck`, `check`, `test`,
  all on the Bun runtime; `packageManager` pinned (D18). Versions pinned in
  W2: Bun 1.4.4, Rust 1.100.1, Node 26.13.1 (`.nvmrc`), TypeScript 6.0.3
  (typescript-eslint does not support TypeScript 7 yet), ESLint 10, Prettier
  3; npm packages at least two weeks old when added
- Prettier formats code and config, not the hand-written Markdown docs
  (`.prettierignore`); ESLint enforces `curly` and `eqeqeq` on top of the
  recommended TypeScript rules. The Svelte plugins for both join in W8 with
  the first Svelte code
- `scripts/roadmap/plan.ts` gets the small type fixes the strict
  `noUncheckedIndexedAccess` setting needs; its output is unchanged (a sync
  dry run shows no changes)
- Root `Cargo.toml`: workspace with `[workspace.package] version = "0.0.0"`
  (the version source of truth), edition, license `AGPL-3.0-only`,
  repository; shared lint settings
- `crates/dbtablesketch-core`: library skeleton with the crate version and
  one test; no dependencies yet
- `crates/dbtablesketch-wasm` and `crates/dbtablesketch-server` are not
  created yet (Phase 1b), so Phase 0 builds only what it tests
- Shared config: `tsconfig.base.json`, Prettier and ESLint configs at the
  root, `rust-toolchain.toml`, `clippy.toml`, `rustfmt.toml`
- Test runners kept apart: `bun test` runs only `scripts/` (its own
  `*.test.ts` files); Vitest runs the workspaces (`apps/web` and the
  `packages/*` that have tests; the website runs `bun test` on its own
  `scripts` and `lib` since D16). Without this, `bun test` would pick up
  Vitest files and fail on them

## W3: CI with gate jobs (DR-02)

`ci.yml` on pull requests and pushes to `develop` and `main`. Each later
workstream adds its own job in its own pull request, so no job runs a
script that does not exist yet:

| Job | Added in | Does |
| --- | --- | --- |
| `changes` | W3 | lists changed files and decides which areas run (as in SendMock) |
| `rust` | W3 | `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test` on Linux and Windows, and on macOS in the job `rust-macos` (check `rust (macos-latest)`), which is not required by itself and runs the tests on `develop` and `main` only, not on pull requests (owner, 2026-12-24) |
| `js` | W3 | `bun install --frozen-lockfile`, `bun run check` (Prettier, ESLint, `tsc`), `bun run test` (script tests), license check (`scripts/ci/licenses.ts`); `svelte-check` and Vitest join when the first Svelte and Vitest code lands (W7, W8) |
| `docs` | W3 | runs on every change (fast, and the em-dash check covers every file): no em-dash characters in tracked files (`scripts/ci/no-em-dash.ts`), relative Markdown links and `#anchors` resolve (`scripts/ci/links.ts`), issue forms, discussion forms and `dependabot.yml` pass a schema check (`scripts/ci/schemas.ts`) |
| `pr` | W3 | pull requests only: the title and every commit message follow the commit format (`feat:[#N] ...`, `chore:[REL-N] ...`, see AGENTS.md), and no commit message, title or description carries a co-author trailer or AI attribution |
| `passed` | W3 | gate: runs always, fails unless every other job succeeded or was skipped; a pull request passes when GitHub had no macOS runner (owner, 2026-12-22), `develop` and `main` do not |
| `version` | W4 | `bun scripts/version.ts check` |
| `roadmap` | W6 | `bun scripts/roadmap/plan.ts --check` |
| `e2e` | W8, in five shards since #428 and eight since #895 | Playwright tests of the app (`app` 1/5 to 5/5, pixel comparisons `parity` 1/3 to 3/3), results uploaded on failure; the website's run is in `website.yml` (W9) |
| `acceptance` | W5 | runs on every change: the script tests with a JUnit report, then `bun scripts/acceptance.ts --reports test-reports` |
| `performance` | Phase 1, #402 | canvas speed budgets (PF-01.4, PF-01.5, PF-03.1) with Playwright, on canvas changes |
| `sql` | Phase 1, #459 | exported SQL runs on MySQL 8.4, MariaDB 12.3 (#864) and PostgreSQL 15 and 19 |

- Unaffected jobs run as fast no-ops on Ubuntu instead of being skipped, so
  every required check always reports
- `scripts/ci/workflow-gates.test.ts` fails when a workflow filters by path
  in its trigger, lacks its gate, has a job its gate does not wait for, or
  has a job-level `if` other than the gate's (a job-level `if` can skip a
  required check); no-ops are step conditions instead
- Every CI check is a small Bun script in `scripts/ci/` with pure functions
  and unit tests (`bun test`), so it runs the same locally and in CI
- Actions are pinned to full commit SHAs with the version in a comment;
  Dependabot updates them weekly
- The `bun` and `cargo` Dependabot entries from W1 land here, now that
  their manifests exist
- Test jobs write JUnit reports (`cargo test` through `cargo2junit` or
  nextest, Vitest and Playwright natively) as artifacts for `acceptance` (so far only the Bun and Vitest reports
  reach it, #514)
- The `pr` check covers merge commits: every commit of the branch lands on
  `develop` as it is, and the merge commit takes the pull request title
  (W10), so both must follow the format. Dependabot adds a colon after a prefix ending
  in `]`, so its titles read `chore:[#310]: ...`; the check accepts that
  form for Dependabot (not yet for titles and the Signed-off-by trailer,
  #515)
- The license check reads every installed package's license and fails on
  one outside the allow list of AGPL-compatible licenses (MIT, ISC, BSD,
  Apache-2.0, MPL-2.0, 0BSD, CC0, Unlicense, BlueOak, LGPL and GPL/AGPL
  3.0, plus data licenses such as CC-BY-4.0); exceptions are listed with a
  reason. Rust gets `cargo-deny` in Phase 1b, when the crates get
  dependencies
- CodeQL default setup for the languages it supports in this repository
  (JavaScript and TypeScript, GitHub Actions and Rust);
  enforced through the rulesets' code scanning rule (W10), not as a named
  required check

## W4: Version script and changelog (DR-03)

`scripts/version.ts` (Bun), with unit tests (`bun test`):

| Command | Does |
| --- | --- |
| `show` | prints the workspace version |
| `check` | every copy (crates, `Cargo.lock`, every `package.json`) matches |
| `next <bump>` | prints the version a bump would make (`beta`, `patch`, `minor`, `major`, `stable`), using commit prefixes since the last tag |
| `bump <bump>` | writes it into every file |
| `changelog` | for a stable: dates `[Unreleased]`; for a beta: refuses an empty `[Unreleased]` |
| `notes [version]` | prints `[Unreleased]` or a dated section |

Rules exactly as in `08-releases.md`, including its two edge cases: no tag
yet counts as stable `0.0.0`, and `beta` is refused when no `feat:` or
`fix:` commit landed since the last tag. The release workflows that call it
(DR-04) come at the end of Phase 1.

Details settled in W4:
- The current version is the newest `v*` tag by SemVer, read with
  `git tag --list` (every tag, not only those reachable from the branch);
  commits since that tag decide the change (`feat!:`/`fix!:`, `feat:`,
  `fix:`)
- `check` covers the workspace `Cargo.toml`, `Cargo.lock` entries of our
  crates, crates that set their own version (inheriting with
  `version.workspace = true` is fine) and every workspace `package.json`;
  Docker labels join in Phase 1b
- `changelog [version] [--date YYYY-MM-DD]` defaults to the workspace
  version and today's date; `[Unreleased]` counts as empty when it lists no
  change, even if it has `### Added` style headings
- The `version` CI job runs `check` on every change (it is fast, and any
  manifest can hold a version copy)

## W5: Acceptance check (DR-06)

`scripts/acceptance.ts` (Bun), with unit tests:

- Reads `docs/plans/acceptance/*.md` (features, criteria, ticks, statuses)
  and the test suites (`// AC: XX-NN.N` in Rust, `test("XX-NN.N ...")` in
  TypeScript)
- Reads the JUnit reports of the CI test jobs (`--reports <dir>`), so
  "has a test" means "has a test that passed in this run"
- Reports, per feature, which criteria have passing tests
- Fails when a feature marked `Accepted` has a criterion without a passing
  test, a test names an ID that does not exist, or the README status line
  disagrees with the files
- Locally it runs without reports and only checks names and the status line

Details settled in W5:
- The `acceptance` job runs the Bun script tests itself to get its JUnit
  report (they take under a second), so it does not depend on the `js` job,
  which is a no-op when no code changed. Reports from Vitest, Playwright and
  Rust join as artifacts once those suites name criteria; a Rust test is
  matched by its function name, found under its `// AC:` comment
- It also fails when a ticked criterion has no test naming it, when an
  `Accepted` feature has an unticked criterion, and when the README table
  differs from the files in a feature's name, phase or criteria count, or
  lists a feature the files do not have
- With `--reports`, an empty reports folder is an error, so a broken report
  step cannot pass as "no tests"

## W6: Roadmap checks (DR-07)

- `scripts/roadmap/plan.ts` gets a `--check` mode for CI (W3 `roadmap`
  job) that fails on a duplicate feature ID or key, an ID without an area,
  and a feature that is in no phase and not listed under "Not building" in
  `03-feature-scope.md` (today such a feature is skipped silently)
- Unit tests for feature parsing, phase ranges and short titles
- `sync.ts` takes its GitHub calls through one small runner that tests can
  replace with a fake `gh` holding state in memory; a test runs the sync
  twice against the fake and checks the second run changes nothing
- The real sync stays a manual command run by the owner
  (`bun scripts/roadmap/sync.ts`): writing to a user-owned project board
  needs a personal token, which CI does not get

Details settled in W6:
- The `roadmap` job runs `plan.ts --check` on every change; `buildRoadmap()`
  also refuses a plan with problems, so the sync can never publish a
  half-valid roadmap
- `sync.ts` is a `runSync()` function with the `gh` runner, paths, dry run
  and pause passed in; the fake (`fake-gh.ts`) understands exactly the
  `gh` calls the sync makes and records every call that changes something
- Board Status is set to Todo only for newly added items, so a phase or
  milestone change no longer resets an item someone moved to Done
- Changed 2026-11-30 (#278, owner): board Status follows the acceptance
  status table (Not started to Todo, In progress to In Progress, Accepted
  to Done; Dropped and the task issues keep the Status they have). Each run
  reads the board once and sets only the Area, Phase, Target and Status
  values that differ, adds missing options to existing fields, and reports
  closed issues the plan does not mark Done (never reopening them)

## W7: Core protocol package (CR-01)

- `packages/core-protocol`: TypeScript types for the envelope, requests,
  responses, operations and events in `09-core-interface.md`
- A conformance test harness that drives a core through messages only, over
  a small `Transport` interface: a direct in-process call in Vitest (Node
  has no browser Web Worker), and `postMessage` to a real worker once the
  TypeScript core exists in Phase 1 (done in Phase 1 with Vitest on the Bun runtime, which has Web Workers:
  `apps/web/src/lib/core/core-worker.test.ts`)
- In Phase 0 the harness runs against a stub that answers `hello`, so the
  harness itself is tested
- Later the Rust types generate these files with `ts-rs` and CI compares
  them (Phase 1b)

Details settled in W7:
- One map type per message family (`RequestMap`, `OperationMap`,
  `EventMap`) with a runtime list of names next to it; a compile-time
  `Exact` check keeps each list and map in step, and a test compares the
  lists with the tables in `09-core-interface.md`, so the doc and the
  package cannot drift apart
- `hello` may answer `core: "stub"`, the harness's own test core
- The harness returns one result per check (envelope, `hello`, ids,
  unknown requests, protocol version), so tests prove it catches broken
  cores as well as passing a good one
- The package has two TypeScript configs: the protocol code has no runtime
  types (it runs in a browser worker), the tests get Bun's
- The root `test` and `typecheck` scripts run every workspace's scripts
  through `bun run --filter`; the `acceptance` CI job adds each package's
  Vitest JUnit report, and the acceptance check matches Vitest's
  `suite > title` names

## W8: App and UI skeletons

- `packages/ui`: shadcn-svelte set up with Tailwind CSS v4, theme tokens
  (light and dark), the first components (button, dialog, dropdown, tooltip,
  sonner), `mode-watcher`, Lucide icons
- `apps/web`: SvelteKit in single-page mode (`adapter-static`, `ssr = false`,
  a fallback page for client-side routes, `?route=` restore at start), base
  path from `PUBLIC_BASE_PATH`, an app shell page with the name, version,
  theme toggle and a "coming soon" editor area (since Phase 1 the diagram list, with the
  editor at `/d/[id]`); `PUBLIC_APP_MODE=static`.
  Pages serves only the site's root `404.html`, so deep links work through
  the website's redirect (W9, `11-ui-architecture.md`)
- The `e2e` CI job (since #428 the whole app suite in shards, eight since #895), first
  with one Playwright smoke test: the shell loads under
  the Pages base path, the theme toggle works, axe finds no violations

Details settled in W8:
- SvelteKit 3 (3.2.0) changed three things the plan assumed: its options go
  to the `sveltekit()` Vite plugin (no `svelte.config.js`), the app's
  tsconfig extends `$app/tsconfig`, and `$lib` is gone in favour of Node
  subpath imports, so app code imports `#lib/...` (`imports` in
  `apps/web/package.json`)
- `packages/ui` is used as source: it exports `./*` from `src/lib` for
  TypeScript, and the app's Vite config aliases every `@dbtablesketch/ui/...`
  import to that source (the deprecated SvelteKit `alias` option is not used)
- The shadcn-svelte CLI (`bunx shadcn-svelte@1.8.1 add`) generated the five
  components from `packages/ui/components.json`; it is not a dependency.
  Their dependencies are pinned exactly in `packages/ui`, and the theme file
  imports `tw-animate-css` itself
- Assets use absolute paths (`paths.relative: false`), otherwise a deep link
  restored by `?route=` would load code from the wrong folder (found by the
  Playwright test)
- `/d/[id]` was a placeholder editor route until the Phase 1 editor
  replaced it, so deep links have a real
  target before the editor lands
- `runed` and `svelte-toolbelt` (used by Bits UI) ship MIT license files but
  no `license` field; they are listed in `scripts/ci/license-exceptions.json`
  with the reason
- Vitest was not used in `apps/web` yet; Phase 1 brought it (#251,
  `apps/web/vitest.config.ts`)

## W9: Website skeleton and Pages deploy (WS-01)

The first bullets below describe the first SvelteKit site; the website was
rebuilt with Next.js and Fumadocs on 2026-11-30 (D16), see "Website rebuilt
with Next.js and Fumadocs" under W10.

- `website/`: SvelteKit static site with the landing page placeholder and
  `/docs/` rendering `docs/wiki/` through mdsvex (sync script as in
  SendMock)
- Early placeholders for Phase 1 features, with no Phase 0 criteria:
  Pagefind search wired in (WS-03) and `/changelog/` from `CHANGELOG.md`
  (WS-06)
- `docs/wiki/index.md` and `getting-started.md` as the first user docs
- `scripts/build-pages-site.ts`: builds the website at the base path and
  `apps/web` at `<base>/app/` into one Pages artifact
- The website's root `404.html` redirects any path under an app
  (`<base>/app/`, later `<base>/next/app/` and `<base>/vX.Y/app/`) to that
  app's root with the rest of the path in `?route=`, keeping the hash; other
  paths show the website's 404 page
- `website.yml`: builds on pull requests (no deploy), deploys on pushes to
  `develop` and by hand; versioned builds (WS-04) come later
- Playwright tests: landing, a docs page and `/app/` load under
  `/dbtablesketch/`, internal links resolve, and reloading a deep app link
  (`/dbtablesketch/app/d/<id>`) opens the app at that route. They run on
  the built artifact in pull requests and against the live site after each
  deploy (WS-01.1)

Details settled in W9 (the website was rebuilt with Next.js and Fumadocs on
2026-11-30, D16; the mdsvex, Pagefind and `resolve()` notes below describe
the first SvelteKit version):
- mdsvex is pinned at 0.12.8: every 1.x release was under two weeks old.
  Pagefind 1.6.0 indexes the docs pages' `data-pagefind-body` part; the
  search box loads Pagefind's own UI from `<base>/pagefind/` and only
  appears in a built site
- The website's root `404.html` is SvelteKit's fallback page
  (`adapter-static` `fallback: "404.html"`, absolute asset paths). The
  redirect to an app runs inline in `website/src/app.html` before anything
  else, so it works on the 404 page and does nothing on other pages; other
  missing paths show the website's error page
- The sync script (`website/scripts/sync-docs.ts`) also turns links between
  wiki pages (`getting-started.md`) into website paths (`getting-started/`)
  and links to other repository files into links to the file on GitHub, so
  `docs/wiki/` keeps reading well on GitHub
- Links use SvelteKit 3's pathname form of `resolve()` (`resolve("docs/")`):
  the route id form drops the trailing slash every page has
- The Playwright tests build the site themselves and serve it through
  `website/scripts/serve-pages-site.ts`, which answers as GitHub Pages does
  (folders, `name.html`, the root `404.html` with status 404). With
  `SITE_URL` they test the live site instead, which the `website live` job
  does after each deploy
- `website.yml` follows the gate rules: no job-level `if`, a deploy decision
  in the `website changes` job (pushes to `develop` and runs by hand on
  `develop`), and the deploy job's environment is empty unless it deploys,
  since pull requests may not use `github-pages`. Its jobs are named
  `website ...` so their checks do not clash with `ci.yml`'s
- The `changes` script gained a `website` area: the website, the app, the
  packages, `docs/wiki/`, `CHANGELOG.md`, the build script and the shared
  setup files
- The site is at https://shibbir.me/dbtablesketch/: GitHub sends
  `shibbirweb.github.io` there, since the owner's user site has a custom
  domain; the base path stays `/dbtablesketch`. The deploy reports the URL
  as `http://`, which redirects to `https://`, so the tests compare paths,
  not whole URLs (found by the first live run)
- WS-01.1 is ticked only after the first deploy from `develop` passes its
  live tests, in a small follow-up pull request

## W10: Rulesets and settings

- After W3 and W9 have reported on a pull request, two rulesets (built as one ruleset, "Core Protection",
  for both branches; see Details settled in W10):
  - "Core protection: develop": pull request required, every check
    required, code scanning results required (CodeQL, no new alerts), no
    force pushes, no deletion, merge commits only (no squash, no rebase),
    so the branch's commit history is kept
  - "Core protection: main": the same, merge commits only (stable
    promotion from `develop`)
- Repository merge settings: merge commits on, squash and rebase merging
  off; the merge commit message is the pull request title, with the
  description as the body
- A small script (as in SendMock) sets the rulesets' required checks to
  every check that passed on a given pull request, so new jobs are added in
  one step
- `scripts/ci/repo-settings.test.ts` reads the repository through the
  GitHub API and checks the default branch, `main` existing, the ruleset and the merge settings (DR-01.1, DR-01.3, DR-01.4). It runs in CI with
  the read-only workflow token (details below)
- `main` receives no pull requests until the first stable release

Website rebuilt with Next.js and Fumadocs (2026-11-30, D16, after W9):
- `website/` is SendMock's setup (Next.js 16 static export, Fumadocs core,
  MDX and UI, Fumadocs static search, Tailwind CSS v4) with our own look
  (blueprint palette, grid, table cards, data grids; D16). Versions are
  SendMock's working set, each at least two weeks old
- The build writes `website/out`; `scripts/build-pages-site.ts` sets
  `NEXT_PUBLIC_BASE_PATH` and copies the app to `out/app/`
- `docs/wiki/` pages carry their title in front matter only (no `# H1`),
  link each other as `./page.md` (Fumadocs resolves those), and links out
  of the wiki go to the changelog page or the file on GitHub
  (`components/mdx.tsx`); the sync script is a plain copy again
- The redirect into the app is `website/public/app-redirect.js`, loaded
  without `async` in the root layout with the base path in
  `data-base-path`, so it runs before anything renders on `404.html`
- Fumadocs opens external nav items (the header's Open the app) in a new
  tab; the hero's button opens the app in the same tab
- The axe tests check the WCAG 2.1 A and AA rules, as SendMock's do:
  Fumadocs' table of contents sits outside a landmark, which only the
  best-practice `region` rule reports
- The changelog page and its parser come from SendMock; their tests name
  WS-06.1

Details settled in W10:
- One ruleset, "Core Protection", covers both `develop` and `main` (as in
  SendMock), instead of one ruleset per branch: the owner had already
  created it with the pull request, deletion and force push rules, so W10
  completed it. It allows only merge commits, requires every check (21
  when W10 landed, taken from #323) and CodeQL results with no new alert of
  any severity, and has no bypass actors
- Merge settings: merge commits on, squash and rebase off, the merge commit
  title is the pull request title and its body the description;
  branches are deleted after merging
- `scripts/ci/repo-settings.ts` holds the expected settings and the checks;
  `--apply` writes the merge settings and the ruleset's base rules.
  `scripts/ci/sync-required-checks.ts <pull request> --apply` sets the
  required checks to every check that passed on that pull request, except
  `rust (macos-latest)`; run it
  after a pull request adds or renames a job
- `scripts/ci/repo-settings.test.ts` tests the rules on fixtures
  everywhere, and the real repository (DR-01.1, DR-01.3, DR-01.4) where
  `CHECK_REPOSITORY_SETTINGS=true`: the CI `acceptance` job, with the
  workflow token. Contributors cannot read the merge settings, so the live
  tests are skipped in their local runs. The acceptance check now also
  finds conditional tests (`test.if(condition)("DR-01.3 ...")`)
- Verified on #324: the workflow token reads the ruleset (DR-01.1 and
  DR-01.3 pass in CI, including the ruleset's merge commits only rule) but
  not the repository's merge settings through REST: `GET /repos/{owner}/{repo}`
  returns `allow_merge_commit`, `allow_squash_merge`, `allow_rebase_merge`
  and `merge_commit_title` only to a token that can write to the
  repository's contents. A fine-grained token with Administration: read
  did not return them either (develop's CI, 2026-12-01)
- CI gets no write token (owner, 2026-12-01): a secret in a step that runs
  `bun install` and our scripts must not be able to push. The merge
  settings are read through GraphQL instead (`repository { mergeCommitAllowed
  squashMergeAllowed rebaseMergeAllowed mergeCommitTitle }`), whose schema
  gives these fields no access note, with the workflow token
  (`contents: read`). Verified on #367: the acceptance job logged "Merge
  settings read through the GraphQL API: all four fields came back" and
  DR-01.4 passed. The live test logs that line on every run. `--apply`
  still writes the settings through REST with the owner's login

## Criteria

The criteria live in `docs/plans/acceptance/` and are not repeated here:
DR-01.1 to DR-01.4, DR-02.1 to DR-02.6, DR-03.1 to DR-03.4, DR-06.1 and
DR-06.2, DR-07.1 to DR-07.4 (`08-distribution-website.md`), CR-01.1 and
CR-01.2 (`07-platform.md`), WS-01.1 to WS-01.3
(`08-distribution-website.md`). The workstream table above says which
workstream ticks which.

## New dependencies

Every dependency is checked for an AGPL-compatible license before it is
added, and CI enforces it from W3 (license check).

| Area | Packages |
| --- | --- |
| Rust | none in Phase 0 (the core skeleton uses only `std`) |
| App and UI | `svelte`, `@sveltejs/kit`, `@sveltejs/adapter-static`, `vite`, `typescript`, `tailwindcss`, `@tailwindcss/vite`, `bits-ui`, `mode-watcher`, `@lucide/svelte`, the shadcn-svelte CLI (run with `bunx`, not installed), and what the shadcn-svelte components pull in: `svelte-sonner`, `tailwind-variants`, `tailwind-merge`, `clsx`, `tw-animate-css` |
| Website | first the app list plus `mdsvex`, `pagefind`, `shiki`; since the rebuild (D16) `next`, `react`, `react-dom`, `fumadocs-core`, `fumadocs-mdx`, `fumadocs-ui`, `next-themes`, `lucide-react`, `@radix-ui/react-icons`, `clsx`, `tailwind-merge`, `tailwindcss`, `@tailwindcss/postcss`, `postcss`, `typescript` |
| Tooling | `prettier`, `prettier-plugin-svelte`, `eslint`, `eslint-plugin-svelte`, `typescript-eslint`, `svelte-check`, `vitest`, `@playwright/test`, `@axe-core/playwright`, `ajv` and `ajv-formats` (form schema check, with the SchemaStore schemas vendored under `scripts/ci/schemas/`, Apache-2.0) |
| CI tools (not npm) | `cargo2junit` or `cargo-nextest` (Rust test reports, W5). The link check is our own `scripts/ci/links.ts` instead of `lychee`: it runs with Bun locally and also checks heading anchors (decided in W3) |
| YAML | `Bun.YAML` for the workflow gates test (`scripts/ci/workflow-gates.ts`); the `yaml` package is not needed |

Exact versions are pinned when each workstream lands.
