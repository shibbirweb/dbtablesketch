# Progress tracker

Where DBTableSketch stands, what is done and what is left. The plan is in
[README.md](README.md) and the phases in
[03-feature-scope.md](03-feature-scope.md); this file only tracks status.
Format copied from our SendMock project.

**Last updated:** 2026-12-06

## Current position

| | |
| --- | --- |
| **Stage** | Phase 0, repository setup (planning complete 2026-11-29) |
| **Current phase** | Development resumed 2026-12-05 with the split-plan process (plan folders, a model per part, parts as GitHub sub-issues). Phase 0 merged (W1 to W10); Phase 1 canvas work under way: the real canvas matches the design preview slice by slice (latest: saving, #480); work runs as small parts on one branch per task, each part a fresh session the adviser starts in an Orca tab (owner, 2026-12-03); the core handoff merged (#459: SQL on real databases, the import and export dialogs and image export on the real editor, crash recovery); saving merged (#480: Save as with This device, Browser or Download, linked folders and files, autosave, open choices, copy into a diagram); PG-10 static mode on Pages and PG-09.4 next (Next up 1); e2e runs only in CI, in five shards (#428); finished work is in [HISTORY.md](HISTORY.md) |
| **Latest release** | none |
| **Next release** | `0.1.0-beta.1`, the static mode editor, at the end of Phase 1 |
| **Blockers** | none |
| **Live preview** | https://shibbir.me/dbtablesketch/ (`shibbirweb.github.io/dbtablesketch/` redirects there) |
| **Feature acceptance** | 0 / 153 features accepted, 294 / 349 criteria ticked (Phase 0 and Phase 1 criteria written) |
| **Repository** | https://github.com/shibbirweb/dbtablesketch (public; `develop` is the default branch, `main` created from the same first commit `c0ae25f`; both protected by the "Core Protection" ruleset since W10) |
| **Roadmap** | 338 issues (328 features, 10 tasks) in 7 milestones on the [project board](https://github.com/users/shibbirweb/projects/8), synced by `scripts/roadmap/sync.ts`; board Status follows the acceptance status (#358): 225 Todo, 108 In Progress, 5 Done (PG-11 to PG-16 added as #409 to #414, 2026-12-02; PG-17 to PG-19, DM-12, EX-13 and EX-14 as #415 to #420, 2026-12-03) |

**Next up:**

The owner (2026-12-02): the real canvas must match the design preview pixel
for pixel, every preview feature must work, and the canvas must stay
stable and fast. Every preview feature is in Phase 1, so the first beta
waits for all of them. The canvas worktrees run one after another (they
all change `features/canvas/`); see the Design preview bullet under Resume
here for what #386 built and where. Canvas parity and speed merged
(#402): every slice adds its new states to the CV-19.4 comparison
(`tests/e2e/design-parity.spec.ts`) and its features to the PF-01.5 speed
scenarios (`tests/performance/canvas-speed.spec.ts`), and keeps both green.
Selection and editing merged (#404): the owner wants every feature exactly
like the preview, look and behavior (drag targets, cursors, hover areas,
double-click actions, menus, shortcuts), and the preview wins over a
criterion (reword it and untick it). Each slice builds from the preview's
own components, moved into `apps/web/src/lib/features/canvas-ui/` and
rendered by both canvases (Svelte Flow stays for the viewport and device
input), and adds behavior tests that run the same steps on both pages
(`tests/e2e/canvas-behavior.spec.ts`).

Every item below gets a plan folder (`docs/plans/tasks/<feature>/`, in
split-plan-skill's delivery mode, format in `tasks/README.md`) before it
starts: all parts share one branch and its draft pull request, CI runs on
every part, each part is a sub-issue, and the adviser starts each part's
session in an Orca tab (owner, 2026-12-03 and 2026-12-05).

1. PG-10 static mode on Pages and PG-09.4 end to end (in progress,
   paused after part 2 by the owner; see Resume here). Saving's later
   items stay for Phase 4b (before 1.0.0): PG-18 install and offline,
   PG-19 merge changes made elsewhere, DM-12 lock, EX-13 editable images,
   EX-14 the HTML file; cloud storage (D19: PG-12 to PG-16) comes after the
   stable release (Phase 5), once the owner has registered the app with
   each provider and added a privacy policy page.
2. Website tests WS-10 (handoff below). User docs (owner, 2026-12-03):
   the pages live today stay as they are; feature worktrees no longer
   change `docs/wiki/` (AGENTS.md, D16), and every feature is written for
   the first stable release (WS-03.4).
3. Phase 0 criteria are all ticked (25 / 25): review Phase 0 against
    `12-phase-0.md`.
4. Settle the D12 memory panel details (needed for PF-02 in Phase 1) and
    the D11 open point (drawing below about 12% zoom). D3, D6 (Phase 1b)
    and D8 (Phase 4) can wait.

## Decisions so far

See [04-decisions.md](04-decisions.md). Decided: Rust backend (D2), all
features free (D2a), AGPL-3.0 (D1), shared Rust core as WASM (D4), Svelte 5 +
Svelte Flow (D5), name DBTableSketch (D9), static and server modes (D10),
storage model (D7), memory panel (D12), shadcn-svelte (D13), UI first
(D14), cloud storage in static mode (D19), saving in static mode (D20), code mode in Phase 2 (D15), website following SendMock in Svelte
(D16), architecture (D17), Bun (D18), releases following SendMock
(`08-releases.md`). Open: D3 crates, D6 app database, D8 AI provider, D11
rendering details, D12 memory panel details.

## Resume here

Only what is open or needed next. Finished work and older log lines are
in [HISTORY.md](HISTORY.md).

- Static mode on Pages (2026-12-06, paused after part 2 by the owner;
  plan `docs/plans/tasks/static-mode-on-pages/` on `feat/static-mode-on-pages`,
  worktree `worktrees/static-mode-on-pages`, draft #489; feature issues #248
  PG-09 and #249 PG-10, part issues #484 to #488): 5 parts. Part 1 (Sonnet)
  added Help > About on both editors (PG-10.3) and part 2 (Opus) the newer
  file banner (PG-09.4); both passed every check on their first push and
  their issues are closed. To resume, a fresh adviser session starts part 3
  (prefetch the app's code and keep the core worker script, PG-10.2; its
  Code section is written, D6) with
  `orca-run-part <worktree> static-mode-on-pages 3 opus`, then parts 4
  (opus) and 5 (sonnet). Left open from part 2: reloading a newer file's
  tab finds no saved diagram, since a read-only file is never written to
  browser storage.

- Saving (2026-12-06, #480 merged, plan in `docs/plans/archive/saving/`;
  feature issues #111, #247, #248, #409, #415, part issues #468 to #479
  and #481): 13 parts (3b added for the owner's linked folder), parts 4
  and 11 on Sonnet, both passing their first check. Parts 1 to 3b put
  every new dialog, menu item and status on the design preview first; the
  owner approved them (D11) after asking for the linked folder in the top
  bar (D9: browsers never give a page a file's path, so Save as > This
  device asks for a folder and shows `folder/file.dbts.json`; a file
  opened from the computer shows its name only, D10). Built: Save as with
  This device, Browser or Download (D4: Download keeps a browser copy and
  downloads on every Save), the clickable save status, the first-visit
  question and a Preferences dialog (D5, D6), linked files kept in
  IndexedDB version 2 (`FileLinks`), Save writing the file with the
  permission asked on the click, the changed on disk question, Unlink
  file, autosave (1 s quiet, 20 s longest, never asking permission),
  `navigator.storage.persist()` with the list's note, File > Open as This
  device and Browser with this window or a new one (a `BroadcastChannel`
  hands the file to the new tab), Shift+drop opens a new tab, reopening
  the last diagram (a stored preference the e2e default turns off, D13)
  and Make a copy into a saved diagram. Save to file is gone; PG-08.5,
  PG-08.8, PG-09.2, PG-09.5, PG-09.6 and PG-09.8 reworded to Save as. 17
  criteria ticked (294 / 349). Left open: a real Chromium may block the
  new tab opened after the file window or a Shift drop as a popup (no
  user activation left; e2e cannot show it, check by hand); a diagram
  opened from a linked file and not yet in browser storage shows
  "unsaved changes" (the preview's rule); with Decide later the first
  visit question shows on every visit until answered or turned off (the
  preview's behavior); Make a copy into a linked diagram writes only its
  browser copy, so its file catches up on its next Save. Still open from
  the core handoff: issue #461 (quoted type names lower-cased on import);
  a primary key written from an index loses its prefix lengths on export;
  a crash before the first diagram opens shows "could not be opened
  again" and leaves an unhandled rejection; `import.apply`'s reply is
  about as large as the `changed` event; the export dialog's drop option
  wording.

- Split-plan process (owner, 2026-12-05, #436): tasks follow the owner's
  split-plan-skill (`.claude/skills/split-plan-skill/`): a plan folder per
  task, a Model per part (Sonnet only for mechanical parts), every part a
  GitHub sub-issue (label `part`), a Code section per part file, parts fix
  their own CI failures, plans archived in `docs/plans/archive/` when done,
  a fresh adviser session after each fold (AGENTS.md, `tasks/README.md`).
  Since 2026-12-06 the vendored skill is 1.1.0 and plans use its delivery
  mode with sync (draft pull request, CI on every part, part issues), so
  `tasks/README.md` keeps only this project's steps. Usage on the presentation task: one Opus part cost about 1% of the
  weekly limit (owner's `/usage` readings).
- E2E in CI only (2026-12-04, owner, #428 merged: the laptop hung while
  part sessions ran Playwright): sessions never run Playwright locally;
  the e2e job runs as five shards at once (`e2e (app 1/3)` to
  `e2e (app 3/3)`, `e2e (parity 1/2)`, `e2e (parity 2/2)`, about 3
  minutes each instead of 12 in one job), required by the ruleset; CI
  artifacts are kept 1 day. Every task's pull request opens as a draft
  when its branch is created, so CI checks each part's push; the last
  part marks it ready (AGENTS.md, `tasks/README.md`). Temp files go in
  `~/prefetch/dbtablesketch/<task>/` (owner), which the owner clears.
  New e2e tests go in small spec files per feature (owner, 2026-12-04;
  AGENTS.md, Small e2e files), and `design-parity-*.spec.ts` files join
  the parity shards.
- Small parts (2026-12-03, owner): sessions ran out of context on whole
  features, so every task is now split into parts in a plan folder
  (`docs/plans/tasks/<feature>/` since 2026-12-05), each done by a fresh headless session the adviser
  starts in an Orca tab in the feature's worktree. All parts share one
  branch and only the last part opens the pull request, so develop never
  gets a half-done feature (owner, 2026-12-03, replacing one pull request
  per part); part sessions commit and push without asking. Done so far
  this way: groups pan speed (#424), tables and view (#426), lines and
  layout (#429) and columns and dialects (#431). The adviser
  launches parts with `~/.local/bin/orca-run-part` and checks first that
  no session already runs in the worktree: Orca sometimes reports a
  failed tab creation ("Timed out waiting for terminal handle") and
  starts the session anyway, up to a minute later; the script waits 3
  minutes for such a tab before reporting a failure.
- Left open: the preview badges 6 sample tables with issues (and one
  selected card differs by the hidden "foreign key without an index"
  badge), the real canvas none until the validation rules are built;
  lines to a dragged table are not drawn while it is far from its saved
  place (they return on drop); on touch, a dragged table or note catches
  up with the finger only on its next move while the view scrolls; line
  labels hide below 25% zoom on the real canvas; a dialect switch's
  Issues entry stays after the column's type is edited; PF-01.5 at 2,000
  tables and 15% went 1 to 6 ms over its 50 ms limit once on CI, and
  RL-09.2 (relationships.spec.ts) failed once and GR-09.2
  (canvas-behavior.spec.ts, real) timed out once (watch them for flakes);
  on the preview the whole diagram shifts about 40 px right about 1.4 s
  after presenting starts (preview only, cause not found, the preview is
  not changed without the owner).
- Design preview (owner, 2026-12-01): `/d/online-shop` and
  `features/design-preview/` stay until the owner confirms they can be
  deleted. The owner uses the preview as the reference for what the real
  canvas still lacks, so no task deletes it, and a canvas slice is done
  only when it matches the preview's look and behavior for its features
  (or the plan records the difference). Since 2026-12-02 (owner) this is
  a rule for every canvas change, checked in CI by CV-19 once built
  (AGENTS.md, `11-ui-architecture.md` Design preview parity). The owner
  may add features to the preview first as the design for the real
  canvas; each one then gets criteria and a comparison. Worktree prompts keep the preview
  out of scope; changes to it are only for design trials the owner asks
  for, inside its own folder. It stays deployed on GitHub Pages
  until the first stable release, then lives in the dev server only
  (owner, 2026-12-01, replacing that day's "development only" decision).
  A build flag (`PUBLIC_DESIGN_PREVIEW`, on by default) gates it with a
  dynamic import; a `stable` channel build always leaves it out, and the
  "Before 1.0" step in `08-releases.md` turns it off for every Pages
  build. Done in #378 (maintenance worktree closed): `hasDesignPreview()`
  in `apps/web/vite.config.ts` defines `__HAS_DESIGN_PREVIEW__`;
  `features/diagrams/sample-diagrams.ts` offers the sample and
  `loadPreviewEditor` (a dynamic import) only with it, so a build without
  the preview has none of its code (checked by
  `scripts/design-preview-flag.ts`, whose test builds the app four ways in
  the `js` and `acceptance` jobs, about 40 s). The start page shows the
  preview note and the Sample diagram section only with the preview. The
  wiki keeps the sample while Pages has it; the website's deep link tests
  create their own diagram, so they still pass after 1.0. `en.ts` still
  holds the preview's messages (unused text in a build without it).
  The preview grew in #386 (2026-12-02, worktree closed; issue #384), 35
  features the owner designed there for the real canvas, each now a
  Phase 1 criterion (Next up 1 to 5; slices merged as #402 and #404): group toolbar and settings (GR-09),
  multi-select and lasso (SE-01), line handles and Tidy line
  (`canvas/manual-route.ts`, RL-12), enums and the dialect switch
  (`preview-dialects.ts`, `mysql-types.ts`, CO-09, DB-14), presentation
  mode (`presentation/`, CV-20), Reset all positions (`canvas/auto-layout.ts`,
  CV-05), flow reversal (RL-04.2), corner resize (TB-11.3), group order and
  locate (GR-10, NV-02.2), collapse and expand all (TB-10.2), the MySQL
  Blog sample (`sample-blog.ts`, `/d/blog`) and column attributes
  (CO-04.2, CO-04.3), reveal in the list (NV-02.3), clipboard (SE-03),
  context menus (`canvas/canvas-context-menu.svelte`, SE-05), Arrange and
  snap guides (`arrange-tables.ts`, SE-10, CV-14.3), nudge (SE-11), the
  shortcuts sheet (NV-11, Ctrl/Cmd+/), undo messages (SE-04.4), zoom to
  selection (SE-08.2, Shift+2), hover a line (RL-04.3), collapse a table
  (TB-13), the command palette (NV-03, now Ctrl/Cmd+K), focus mode
  (CV-21), column display (CV-22), issue badges (CV-23), column templates
  (CO-21), locked tables (TB-14), line labels (RL-10.3), search dimming
  (NV-07.2), the zoom menu (CV-17.4) and first-run tips (CV-24). The
  online shop grew to 17 tables, 14 lines, 6 groups, 3 enums and 3 notes
  covering every case, as the CV-19 fixture. Shared changes the owner
  approved: the neutral dark theme (`packages/ui/src/theme.css`, the
  website's `global.css`), optional shell slots `dialectControl`
  (status bar) and `afterViewSwitch` (top bar), and the start page's two
  sample cards. The preview has its own Playwright spec
  (`editor-design-preview.spec.ts`, 54 tests) and unit tests for routes and
  layout. Where the preview and an older criterion differed, the preview
  won (SE-03.1 paste offset, NV-03 shortcut).
- Tooling: Bun runs everything (`bun run check`, `bun run test`, the
  scripts in `scripts/` and `scripts/ci/`); Node 26.13.1 from `.nvmrc`
  only for Playwright (`cd apps/web && nvm use && bun run test:e2e`;
  Chromium is installed locally). Rust 1.100.1 pinned; run `cargo clean`
  after local Rust builds. SvelteKit 3: options in `apps/web/vite.config.ts`,
  `#lib/...` imports, `packages/ui` used as source.
- CI jobs: `changes`, `rust` (Linux, macOS, Windows), `js`, `docs`, `pr`,
  `version`, `acceptance`, `roadmap`, `e2e (app 1/3)` to `e2e (app 3/3)`
  and `e2e (parity 1/2)`, `e2e (parity 2/2)` (five
  shards at once, Playwright `fullyParallel`, since 2026-12-04), `performance`
  and the `passed` gate, plus
  CodeQL (actions, JavaScript and TypeScript, Rust). W9 adds `website.yml`:
  `website changes`, `website build`, `website deploy`, `website live`,
  `website passed`. Bun now uses its
  isolated `node_modules` layout; the license check reads it.
- GitHub: `develop` is the default branch, `main` is still at `c0ae25f`;
  the "Core Protection" ruleset protects both (W10). Board: PLAN-01 to PLAN-04 Done and closed (the board
  closes issues set to Done). Merges done on github.com use the noreply
  email until the owner sets the commit email in Settings > Emails.
- Resume prompt: "Read AGENTS.md and docs/plans/PROGRESS.md, then continue
  with the first item under Next up."

## Update log

Recent entries; older ones are in [HISTORY.md](HISTORY.md#update-log).

- 2026-12-04: Groups pan speed merged (#424, 3 parts plus 2b in one
  branch): the grid on whole pixels and group borders as straight dashed
  sides with rounded corners (owner, option B); develop's speed check
  green again. Task file folded and deleted; the groups and notes bullet
  moved to HISTORY.md.
- 2026-12-04: Tables and view merged (#426, 15 parts plus 7b and two
  check fixes on one branch): collapse, locked tables, focus mode, column
  display, issue badges, search dimming, the dots grid, the minimap,
  first-run tips and edge scrolling as in the preview on the real canvas;
  19 criteria ticked (221 / 349), CV-01.4 added; issue #256 reopened. Task
  file folded and deleted; the groups pan speed bullet moved to
  HISTORY.md. Next up is lines and layout.
- 2026-12-04: E2E in CI only (owner): sessions stop running Playwright on
  the laptop, the e2e job runs as five shards, artifacts are kept 1 day,
  and each task's pull request opens as a draft so CI checks every part.
- 2026-12-04: E2E in CI only (#428, owner): five e2e shards at once,
  never Playwright on the laptop, artifacts kept 1 day, task pull
  requests open as drafts. Lines and layout merged (#429, 11 parts):
  line labels, hover, lines shaped by hand, file format version 4, Reset
  all positions, fit to view as in the preview; 15 criteria ticked
  (235 / 349). Task file folded and deleted; the tables and view bullet
  moved to HISTORY.md. Next up is columns and dialects.
- 2026-12-04: Small e2e files (owner): new e2e tests go in a spec file
  per feature, never appended to a large one; the parity project takes
  every `design-parity-*.spec.ts`. Columns and dialects started
  (`worktrees/columns-and-dialects`, draft #431).
- 2026-12-04: Small e2e files (#432). Columns and dialects merged (#431,
  10 parts): attributes, enums on both dialects, the empty enum issue,
  column templates and the dialect switch, with the owner's attribute,
  width and conversion decisions applied to the preview too; 14 criteria
  ticked (244 / 349). Task file folded and deleted; the lines and layout
  bullet moved to HISTORY.md. Next up is presentation and the command
  palette.
- 2026-12-04: Preview fixes merged (#434): the owner's four answers
  (template ids, note Escape, menu Escape, Shift+1) and the start page's
  "Design previews" wording. Development paused by the owner for a few
  days, with GitHub in sync.
- 2026-12-05: Development resumed (owner). Split-plan process: the
  owner's split-plan-skill vendored in `.claude/skills/`, plan folders
  per task, a Model per part (Sonnet trial on mechanical parts), parts
  fix their own CI failures, a fresh adviser after each fold.
- 2026-12-05: Split-plan process merged (#436). Plans now move to
  `docs/plans/archive/` when a task is done, and every part is a sub-issue
  of its feature issue (owner). Presentation and the command palette
  started (8 parts, #437 to #444).
- 2026-12-06: Presentation and the command palette merged (#445, 9 parts,
  2 on Sonnet): CV-20.1 to CV-20.9 and NV-03.1 ticked (254 / 349); the plan
  archived in `docs/plans/archive/presentation-and-palette/`; the
  columns and dialects and preview fixes bullets moved to HISTORY.md.
  Next up is the core handoff.
- 2026-12-06: split-plan-skill updated to 1.1.0 in `.claude/skills/`;
  `tasks/README.md` slimmed to name its delivery mode (with sync, CI on
  every part, part issues) and keep only this project's steps.
- 2026-12-06: Core handoff planned in delivery mode (10 parts, #449 to
  #458): import dialog on the preview first (owner), the export dialog on
  the real editor (owner), DM-04.2 moved to saving (owner), image export
  left for a later task; EX-02.2 now names PostgreSQL 15 and 19.
- 2026-12-06: Core handoff parts 1 to 4b done: SQL export runs on MySQL
  8.4 and PostgreSQL 15 and 19 (index prefix lengths kept, file format
  version 5, owner), conformance coverage, SQL files open, the import
  dialog on the preview (approved by the owner). Issue #461 filed.
- 2026-12-06: Core handoff merged (#459, 16 parts): image export joined
  the task (owner, D14), drops on an open diagram go to the import dialog
  (D15), SVG uses system fonts (D17), the image comparison accepts
  antialiasing at corners, line ends and bends (D18); the three `sql
  (...)` jobs are required checks; 23 criteria ticked (277 / 349); the
  plan archived in `docs/plans/archive/core-handoff/`; the presentation
  bullet moved to HISTORY.md. Next up is saving.
- 2026-12-06: Saving merged (#480, 13 parts with 3b, 2 on Sonnet): the
  preview design first, the owner's linked folder (D9) and approval (D11),
  then Save as, linked files, autosave, open choices, reopening the last
  diagram and copy into a diagram on the real editor; 17 criteria ticked
  (294 / 349), six reworded from Save to file to Save as; the plan
  archived in `docs/plans/archive/saving/`; the core handoff bullet moved
  to HISTORY.md. Next up is PG-10 static mode on Pages. The roadmap
  sync's issue hashes for the five saving features followed in #483.
- 2026-12-06: Static mode on Pages planned (5 parts, #484 to #488, draft
  #489); parts 1 (About, Sonnet) and 2 (newer file banner) done and green,
  then paused by the owner; part 3 is next.
