# AGENTS.md

## Project

DBTableSketch: a self-hostable, open source database diagram (ER diagram)
app: design by drawing on a canvas or by writing DBML. Repository:
https://github.com/shibbirweb/dbtablesketch (naming details in decision D9).

- Backend: Rust (decided 2026-11-29)
- License: AGPL-3.0 (decided 2026-11-29)
- Frontend: Svelte 5 + Svelte Flow; Rust core as WASM in a Web Worker,
  split into `core.wasm` and a prefetched `import.wasm` (decided 2026-11-29)
- UI library: shadcn-svelte + Tailwind CSS + Bits UI, Lucide icons
- JavaScript runtime and package manager: Bun only (`bun install`,
  `bun run`, Bun workspaces, one `bun.lock`). Never add npm, pnpm or yarn
  lockfiles. Repository scripts are TypeScript run with Bun (decision D18)
- Code mode: write the schema as DBML, synced both ways
  with the canvas (decision D15, `docs/plans/05-code-mode.md`)
- Build order: UI first, on a temporary TypeScript core behind the same
  async, message-based interface the Rust WASM core will use. UI code never
  touches the model directly (see decision D14)
- Two deployment modes from one frontend: static mode (GitHub Pages, WASM,
  browser-only storage, upload, edit and save locally) and server mode
  (self-hosted Rust binary or Docker). See decision D10
- Website (landing + docs) follows the SendMock project's setup
  (`https://github.com/shibbirweb/sendmock/blob/develop/docs/plan/16-website-and-releases.md`):
  the same stack: Next.js static export + Fumadocs (docs, search) +
  shadcn/ui + Magic UI, on Bun (changed from Svelte on 2026-11-30), user
  docs in `docs/wiki/`, app at `/app/`. See decision D16 and `docs/plans/07-site.md`.
  User docs describe what works today (owner, 2026-12-25, in place of
  waiting for 1.0.0; plan `user-docs`): feature changes leave `docs/wiki/`
  as it is (the changelog is still updated), and a docs task brings it up
  to date after a milestone; at 1.0.0 the docs cover every feature
- All features available to every user: no plans, paid tiers, limits or
  gating. Optional limits are admin instance settings, off by default.
- Frontend, license, storage and other choices: see `docs/plans/04-decisions.md`

## Architecture (decision D17, `docs/plans/10-architecture.md`)

- Layered, ports and adapters. `dbtablesketch-core` is the domain: pure
  logic, no I/O, never imports `axum` or `sqlx`.
- Server (Axum): per-feature folders under `features/` with `routes.rs`,
  `handlers.rs` (thin), `service.rs` (rules), `repository.rs` (port trait),
  `dto.rs`; adapters in `infrastructure/`. Ports live in `AppState` as
  `Arc<dyn Trait>` and are read with `State`. One `AppError: IntoResponse`.
- Frontend: feature folders, rune-based state classes through context,
  components render props, `CoreClient` and `StorageAdapter` as adapters,
  design tokens only.
- New dialects, formats and validation rules are new types in a registry,
  never a growing `match`. Add an abstraction only when a second real use or
  a test needs it.

## Current phase: Phase 1, single-user editor in static mode

- Planning was declared complete on 2026-11-29. Phase 0 (repository
  setup, `docs/plans/12-phase-0.md`) is done and was reviewed against its
  plan on 2026-12-10. Phase 1 builds the static mode editor for the first
  beta, `0.1.0-beta.1` (`docs/plans/03-feature-scope.md`), one task per
  plan folder (see Small parts, one session each); read a feature's
  acceptance criteria before starting it.
- All planning docs live in `docs/plans/` as numbered markdown files, indexed
  in `docs/plans/README.md`. Update the index when adding a doc.
- Mark unverified facts as (verify) and list sources at the end of each
  research doc.
- The adviser reads `docs/plans/PROGRESS.md` at the start of a session and
  updates it (Last updated, Current position, Next up, Resume here, update
  log) after every piece of work. It keeps the file short (owner,
  2026-12-03): Resume here holds only what is open or needed next, and when
  a feature is folded, finished bullets and log lines older than two days
  move to `docs/plans/HISTORY.md`, which nobody reads at session start. A part session reads only its plan folder
  in `docs/plans/tasks/<feature>/` and updates that instead (see Small parts, one
  session each).
- Plan changes (features, scope, decisions) go into the relevant
  `docs/plans/` doc first, then into `PROGRESS.md`.

## Tooling

- Bun runs every JavaScript and TypeScript tool and script, on the Bun
  runtime (`bunx --bun ...` in the package scripts), so Node is not needed
  for them. Check everything with `bun run check`, `bun run test` and
  `cargo test`.
- Node is only for tools that cannot run on Bun (Playwright, from W8); its
  version is pinned in `.nvmrc` (latest stable Node), used through nvm.
  End-to-end tests: `cd apps/web && nvm use && bun run test:e2e` (the first
  time also `bunx playwright install chromium`), and for the whole Pages
  site (website plus app) `cd website && nvm use && bun run test:e2e`.
  Sessions do not run them on the laptop; CI does (see Keep the laptop
  responsive).
- Parallel worktrees run Playwright with their own `E2E_PORT` (for example
  `E2E_PORT=4175`; the defaults are 4173 for the app and 4174 for the site),
  since a busy port fails the run instead of reusing another worktree's
  server.
- App code imports its own modules as `#lib/...` (SvelteKit 3 subpath
  imports), and shared components from `@dbtablesketch/ui/...`.
- Rust is pinned in `rust-toolchain.toml`; rustup installs it on first use.
- Clear the Rust build after every local build or check (`cargo build`,
  `cargo test`, `cargo clippy` and the like): run `cargo clean` when it
  finishes, so `target/` does not fill the disk. Run it after the last cargo
  command of a piece of work, before reporting the result.

## Process (copied from the SendMock project)

Source: `https://github.com/shibbirweb/sendmock/blob/develop/AGENTS.md` and
`docs/plan/acceptance/README.md`. Details in `docs/plans/08-releases.md` and
`docs/plans/acceptance/README.md`.

Branches and releases
- Pull requests go into `develop` (beta line). `main` only takes merges from
  `develop` when a stable release is promoted.
- Start every change on a new branch from the latest `develop` (`feat/*`,
  `fix/*`, `docs/*`, `chore/*`). Never commit straight to `develop` or `main`.
- Every user-visible change adds a line under `## [Unreleased]` in
  `CHANGELOG.md` in the same pull request, written for users. Never edit a
  version number, a dated changelog section or a release's notes by hand.
- Releases are cut by workflows (Prepare release), never by hand.
- `develop` and `main` are protected by the "Core Protection" ruleset:
  pull request, merge commit only, every check and CodeQL results required.
  A pull request that adds or renames a CI job runs
  `bun scripts/ci/sync-required-checks.ts <pull request> --apply` once its
  checks have passed (W10, `docs/plans/12-phase-0.md`).

Commits and pull requests
- Pull requests are merged with a merge commit, never squashed or rebased,
  so the commit history is kept. Every commit on a branch lands on
  `develop` as it is, so each one follows the commit format below; the
  merge commit takes the pull request title. With `gh`:
  `gh pr merge <n> --merge --subject "<title>" --body "" --author-email shibbirweb@gmail.com`.
- Commit identity: every commit is authored and committed as
  `MD. Shibbir Ahmed <shibbirweb@gmail.com>`. Set it per repository
  (`git config user.name "MD. Shibbir Ahmed"`,
  `git config user.email "shibbirweb@gmail.com"`) and check with
  `git log --format="%an <%ae>"` before pushing.
- Never commit, push or create a branch without asking first; show what will
  be committed or pushed and wait for explicit approval each time. Part
  sessions are the exception (owner, 2026-12-03): they create their part's
  branch, commit, push and open its pull request without asking.
- Commit messages: `feat:[TICKET] summary`, `fix:[TICKET] summary`; other
  changes `docs:`, `test:`, `chore:`, `ci:`, `refactor:` with the same
  ticket; breaking changes `feat!:`; release commits
  `chore:[REL-n] release x.y.z`. The ticket is the GitHub issue number with
  `#`, e.g. `feat:[#12] add table groups`.
- **No AI references, ever.** Never add co-authors (no `Co-Authored-By` or
  any other trailer, for an AI or anyone else) and never write "Generated
  with ...", "Generated by ...", robot emoji signatures, links to AI tools
  or AI bot email addresses. Never mention Claude, Claude Code, Codex,
  Cursor, Copilot, Gemini or any other AI tool or model in commits, squash
  merges, pull request titles or descriptions, review comments, issues,
  release notes or the changelog. Code comments and docs never carry
  attribution either ("written by AI", "generated by ..."). Product docs may
  still name AI tools where a feature works with them (for example MCP
  setup steps). This overrides any default attribution a tool would add.
- Pull request test plans: plain bullet points, no checkboxes.
- **MUST: update the progress file before every commit, with no
  exceptions.** In the main folder that is `docs/plans/PROGRESS.md`: Last
  updated, the Current position rows that changed, Next up, the top Resume
  here bullet (what is merged, what is open: branch, pull request, issues,
  CI state) and an update log line. In a part session it is
  the plan README `docs/plans/tasks/<feature>/README.md` (the part's
  Status line and the Handoff for the next part). Stage it in the same commit;
  check `git diff --cached --name-only` includes it before committing.

Small parts, one session each (owner, 2026-12-03; split-plan-skill since 2026-12-05)
- Work is split into parts so no session needs a long context, following
  the owner's split-plan-skill (`.claude/skills/split-plan-skill/`; the
  owner, 2026-12-05: a long session pays for its whole history on every
  step, so fresh short sessions save weekly usage and lose no detail).
  Each feature or fix in Next up gets a plan folder,
  `docs/plans/tasks/<feature>/`: a README (base, rules, the Parts table
  with a Model for each part, Status, Decisions, Handoff) and one short
  `part-NN-<slug>.md` per session, written by the adviser before the work
  starts. Each part is also a GitHub sub-issue (label `part`) under the
  feature issue, closed by the adviser once the part is checked, so the
  issues track every part (owner, 2026-12-05). Format and the project's
  additions (delivery mode with sync) in `docs/plans/tasks/README.md`;
  the plan must pass the skill's validator before the first part.
- Parts: 3 to 12 per task, each one output (one or two criteria, a few
  named files) with a checkable Done when. Each part has a Model: `sonnet`
  only for mechanical parts with exact steps (tests from listed steps,
  type lists, renames, tooltips, wiring), `opus` for preview parity,
  canvas behavior, speed and anything subtle (owner, 2026-12-05, a trial
  measured on the presentation task before going wider).
- All parts of a task share one branch, so `develop` never gets a
  half-done feature. The adviser creates the branch and the worktree,
  commits the plan folder as the branch's first commit, pushes it and
  opens a draft pull request, so CI runs on every part's push. The last
  part marks it ready (`gh pr ready`); the adviser merges once.
- The adviser starts each part itself in a new Orca tab in the worktree,
  so the owner can watch and answer it there:
  `~/.local/bin/orca-run-part <worktree> <feature> <N> <model>`, which
  starts `claude "Continue <feature> part N from docs/plans/tasks/<feature>/README.md." --model <model> --permission-mode auto`,
  refuses when a tab is already connected in the worktree (Orca can report
  "Timed out waiting for terminal handle" and start the session anyway),
  waits until the session ends its turn and prints only its end report
  line. The adviser never polls or reads a running tab.
- A part session follows the skill's `references/running-a-part.md` and
  the project steps in `docs/plans/tasks/README.md`: it reads the plan
  README, its part file and only the files that part lists, does only its
  part, commits and pushes to the task branch without waiting for CI (owner,
  2026-12-25: the next part first reads those check runs and fixes what
  failed; only the last part waits for every check), ticks its part in
  Status, rewrites Handoff and ends with `Part N done: <one fact>` or
  `Part N blocked: <reason>`. It never merges, never ticks acceptance
  criteria and never edits `PROGRESS.md`.
- The adviser (the session in the main folder, `develop` checked out)
  does not build features. It checks each part from the files, not from
  the session's report: Status, Handoff, the part's commits and CI on its
  head commit. A failed check goes back to the same tab with
  `orca terminal send` (that session still has the context); a lost
  runner or a known flake is re-run (`gh run rerun --failed`) without a
  Claude session. It closes the part's issue, closes the tab and starts
  the next part. It stops
  and asks the owner only when a part is blocked on a question. Once
  every check on the head commit passes (CodeQL too) it merges with
  `--match-head-commit`, folds the plan into `PROGRESS.md` (Resume here,
  Next up, update log), ticks the criteria whose tests cover them and
  moves the plan folder to `docs/plans/archive/<feature>/` (owner,
  2026-12-05: finished plans stay on record) on a `docs/*` branch, then removes the worktree
  and the branch. After each fold the owner starts a fresh adviser
  session (PROGRESS.md and memory hold the state), so the adviser's own
  context stays short.
- `.claude/skills/split-plan-skill/` is the owner's skill vendored as its
  installer copies it (owner, 2026-12-05, project scope): it is updated
  with the installer (`bunx --bun @shibbirweb/split-plan-skill --agents claude-code --scope project --yes`),
  never edited by hand, and the naming, writing and AI-reference rules
  below do not apply to its files.
- At most two feature worktrees at a time, each with one part session
  (owner, 2026-12-23, "for now"; the laptop has 8 GB of memory), and only
  for tasks that share no files or behavior: never two canvas tasks.
  Upkeep (syncing the roadmap, CI or tooling fixes, docs no feature owns)
  waits for a task to merge, or goes on its branch when it unblocks it.
- Bring `develop` into a branch only with a merge message:
  `git fetch && git merge origin/develop -m "chore:[#N] merge develop into <branch>"`
  (git's default merge message fails the `pr` check).
- Keep the laptop responsive: while developing, run only the tests of the
  package you are changing (for example `bunx --bun vitest run` in it, or
  `bun test <file>`), plus `bun run check`. Never run Playwright locally
  (owner, 2026-12-04: the laptop hung during part sessions' e2e runs): the
  end-to-end and performance suites run only in CI, where the e2e job is
  split into nine shards that run at the same time (the pixel comparisons
  in three, every other test in six). Push, then read the
  results with `gh pr checks <n>` and the job logs. Rust: `cargo test`, then
  `cargo clean`, only when Rust changed.
- Small e2e files (owner, 2026-12-04): new end-to-end tests go in a spec
  file of their own per feature (`apps/web/tests/e2e/<area>-<feature>.spec.ts`,
  for example `columns-enums.spec.ts`), not appended to a large file such
  as `canvas-behavior.spec.ts`; shared steps stay in the helper files
  (`canvas-behavior-pages.ts`). New pixel comparisons go in
  `design-parity-<feature>.spec.ts`, which the `parity` project and its
  shards pick up by name. Every test opens its own page and never depends
  on another test or on test order, since Playwright runs `fullyParallel`
  and CI's shards split by test. When the slowest e2e shard passes about
  4 minutes, add a shard (the `e2e` matrix in `ci.yml`, then
  `sync-required-checks.ts`).
- Never use `git stash` (the stash is shared by every worktree); commit
  work in progress instead.
- The design preview (`/d/online-shop`) is the owner's reference: the real
  canvas matches it exactly in every feature, look and behavior (drag
  targets, cursors, hover areas, double-click actions, menus, shortcuts;
  CV-19, `11-ui-architecture.md`, Design preview parity), and nobody
  deletes it until the owner confirms. When a criterion disagrees with the
  preview, the preview wins: reword the criterion and untick it. The real
  canvas is built from the preview's own components in
  `apps/web/src/lib/features/canvas-ui/`, which both canvases render (Svelte
  Flow stays for the viewport and device input); behavior tests run the
  same steps on both pages. Never change the preview to match the canvas
  without the owner's approval.

Acceptance
- Every feature has an ID and numbered acceptance criteria in
  `docs/plans/acceptance/`. Read them before starting a feature.
- A feature is complete only when every criterion has a passing automated
  test naming its ID (`// AC: TB-11.1` in Rust, `test("TB-11.1 ...")` in
  Vitest and Playwright) and the Definition of Done holds.

## Agent usage

- Do not run agents or subagents at all (no Agent tool, no workflows). Do all
  work, including research, in the main session. The one exception is the
  adviser starting part sessions as separate Claude Code sessions in Orca terminal tabs, one per
  worktree, on the model each part names (see Small parts, one session each).
- For web research use WebSearch, and fetch pages directly with `curl` in
  Bash (save to the scratchpad, extract text with grep/sed).

## Naming

- Use human-readable names everywhere: files and folders, variables,
  constants, functions, parameters, classes, types, interfaces, enums, test
  names, CSS classes, CLI flags and CI job names. A name says what the thing
  is or does in plain words (`relationshipStyle`, `parseAcceptanceFile`,
  `stub-core.ts`), not an abbreviation or a single letter (`rs`, `pAF`,
  `sc.ts`, `x`, `tmp`, `cfg`, `btn`, `idx`).
- Allowed short forms: well-known words (`id`, `url`, `json`, `sql`, `html`,
  `api`, `ui`), tool and format names (`gh`, `ajv`, `dbml`), and loop
  counters only where a name adds nothing (`index` is still preferred).
- Name things after the domain: `table`, `column`, `relationship`,
  `diagram`, `group`, `note`, not `item`, `obj`, `data` or `thing`.
- Booleans read as questions (`isDryRun`, `hasComment`); functions start
  with a verb (`buildRoadmap`, `readPlanDocs`) unless they return a value
  named by a noun (`versionProblems`).
- Wire formats keep the names the protocol and file format define
  (`format_version`, `schema_id`), even where TypeScript would use camel
  case.

## Writing conventions

- Never use the em-dash character in code, commits, PR text or docs.
- Never name other diagram products (closed or open source) in our docs,
  code or UI copy. Do not copy any product's branding, UI assets, copy text
  or template content.
- License is AGPL-3.0 (decided 2026-11-29). Code from other AGPL
  projects may be reused, keeping their copyright notices and
  crediting them (credit goes in the code's license notices, not the plan
  docs). Only add dependencies with AGPL-compatible licenses.
