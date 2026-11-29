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
  Every feature change updates its docs page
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

## Current phase: Phase 0, repository setup

- Planning was declared complete on 2026-11-29. Phase 0 follows
  `docs/plans/12-phase-0.md`, one workstream per pull request; read a
  feature's acceptance criteria before starting it.
- All planning docs live in `docs/plans/` as numbered markdown files, indexed
  in `docs/plans/README.md`. Update the index when adding a doc.
- Mark unverified facts as (verify) and list sources at the end of each
  research doc.
- Read `docs/plans/PROGRESS.md` at the start of a session and update it
  (Last updated, Current position, Next up, Resume here, update log) after
  every piece of work. In a worktree, update your own
  `docs/plans/progress/<feature>.md` instead (see Parallel work).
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
  be committed or pushed and wait for explicit approval each time.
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
  CI state), the Parallel work table and an update log line. In a worktree
  it is the worktree's own `docs/plans/progress/<feature>.md` (format in
  `docs/plans/progress/README.md`); a worktree never edits `PROGRESS.md`.
  Stage it in the same commit; check `git diff --cached --name-only`
  includes it before committing.

Parallel work (adviser and worktrees)
- The session in the main folder (`develop` checked out) is the adviser. It
  plans the work and splits it into subtasks with clear file ownership,
  creates a git worktree for each (`git worktree add worktrees/<name> -b
  <branch> origin/develop`, then `bun install`) with a starting prompt,
  checks CI on their pull requests, merges them once every check is green,
  watches the deploy and live tests, and resolves anything that spans
  subtasks (shared files, hand-offs, merge order). It keeps `PROGRESS.md`
  and its Parallel work table, folding each subtask's progress file in when
  it merges. It does not build features itself, only small fixes to shared
  setup.
- Each worktree session builds one feature on its own branch, inside the
  folders the adviser gave it, and opens one pull request into `develop`.
  It never merges its own pull request and never touches another
  worktree's folders.
- The adviser reads every worktree's state with
  `bun scripts/worktrees-status.ts` (branch, ahead and behind `develop`,
  uncommitted files, last commit, pull request and checks, and the progress
  file read straight from the worktree's folder) and steers the worktree
  sessions: it sends them instructions (start, pause, rebase on a hand-off,
  fix a failing check, open or update the pull request), and they follow
  them. Sessions report back through their progress file and pull request.
- Before starting a subtask, the adviser checks its folders do not overlap
  with running worktrees (`git worktree list` and the Parallel work table).
- Bring `develop` into a branch only with a merge message:
  `git fetch && git merge origin/develop -m "chore:[#N] merge develop into <branch>"`
  (git's default merge message fails the `pr` check).
- Keep the laptop responsive: while developing, run only the tests of the
  package you are changing (for example `bunx --bun vitest run` in it, or
  `bun test <file>`). Run heavy suites once before pushing, and only
  through `bun scripts/run-exclusive.ts <command>`, which lets one heavy run
  at a time go ahead across all worktrees and makes the others wait:
  Playwright (`bun run test:e2e` already uses it, with at most 2 browser
  workers locally) and Rust (`bun scripts/run-exclusive.ts cargo test`,
  then `cargo clean`). Leave the full matrix to CI.
- Never use `git stash` (the stash is shared by all worktrees); commit
  work in progress instead. Never change files in another session's
  worktree while it is working.
- The repository deletes a pull request's branch when it merges; the
  adviser restores a worktree's branch afterwards
  (`git push origin <sha>:refs/heads/<branch>`) while its worktree keeps
  working.

Acceptance
- Every feature has an ID and numbered acceptance criteria in
  `docs/plans/acceptance/`. Read them before starting a feature.
- A feature is complete only when every criterion has a passing automated
  test naming its ID (`// AC: TB-11.1` in Rust, `test("TB-11.1 ...")` in
  Vitest and Playwright) and the Definition of Done holds.

## Agent usage

- Do not run agents or subagents at all (no Agent tool, no workflows). Do all
  work, including research, in the main session.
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
