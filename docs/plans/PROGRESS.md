# Progress tracker

Where DBTableSketch stands, what is done and what is left. The plan is in
[README.md](README.md) and the phases in
[03-feature-scope.md](03-feature-scope.md); this file only tracks status.
Format copied from our SendMock project.

**Last updated:** 2026-12-05

## Current position

| | |
| --- | --- |
| **Stage** | Phase 0, repository setup (planning complete 2026-11-29) |
| **Current phase** | Development resumed 2026-12-05 with the split-plan process (plan folders, a model per part); presentation and the command palette under way. Phase 0 merged (W1 to W10); Phase 1 canvas work under way: the real canvas matches the design preview slice by slice (latest: columns and dialects, #431: the attributes row and badges, enum values, MySQL enums, PostgreSQL named enums, the empty enum issue, column templates, the dialect switch with its issues); work runs as small parts on one branch per task, each part a fresh session the adviser starts in an Orca tab (owner, 2026-12-03); presentation and the command palette next; saving planned (Next up 3); e2e runs only in CI, in five shards (#428); finished work is in [HISTORY.md](HISTORY.md) |
| **Latest release** | none |
| **Next release** | `0.1.0-beta.1`, the static mode editor, at the end of Phase 1 |
| **Blockers** | none |
| **Live preview** | https://shibbir.me/dbtablesketch/ (`shibbirweb.github.io/dbtablesketch/` redirects there) |
| **Feature acceptance** | 0 / 153 features accepted, 244 / 349 criteria ticked (Phase 0 and Phase 1 criteria written) |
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

Every item below is split into small parts in a task file
(`docs/plans/tasks/<feature>.md`, format in `tasks/README.md`) before it
starts; all parts share one branch, the adviser starts each part's session
in an Orca tab, and only the last part opens the pull request (owner,
2026-12-03).

1. Presentation and the command palette: CV-20 presentation mode (the
   `afterViewSwitch` top bar slot, a text's double-click opens it for
   editing as in the preview), NV-03 (Ctrl/Cmd+K).
2. From the core handoff below: EX-02.2 (exported SQL run on MySQL 8.4 and
   PostgreSQL 15 and 18 in CI), the import dialog (IM-01; then tick
   IM-02.1, IM-03.1, IM-04.1, PG-09.1 and EX-01.2 once image export
   respects the scope), CR-05.1 and CR-05.2, CR-02.4 crash recovery,
   CR-02.2, and tick CR-02.1. DM-04.2 is unblocked. A good maintenance or
   second worktree while the canvas slices run, since it stays in `core/`
   and the import and export features.
3. Saving (owner, 2026-12-02 and 2026-12-03, D20): PG-08.8 ask the
   browser to keep the app's storage, PG-08.9 reopen the last diagram,
   PG-09.5 to PG-09.10 linked files (a diagram opened from or saved to a
   file stays linked and Save writes it too, in Chrome and Edge; a check
   for changes made on disk; File > Unlink file; write permission asked
   on the click; Open in this window or a new one), PG-11 the Save as
   dialog (This device, Browser, Download), the clickable save status and
   the first-visit question, PG-17 autosave for browser and linked files.
   The new dialog, menu items and status go into the design preview first,
   with the owner's approval. It stays in `lib/storage/` and
   `features/diagrams/` (and the top bar), so it can run as the second
   worktree beside a canvas slice. Before 1.0.0 (Phase 4b): PG-18 install
   and offline, PG-19 merge changes made elsewhere, DM-12 lock, EX-13
   editable images, EX-14 the HTML file. Cloud storage itself (D19: PG-11 Save as dialog, PG-12 Google
   Drive, PG-13 OneDrive and SharePoint, PG-14 Dropbox, PG-15 GitHub,
   PG-16 opt-in) comes after the stable release (Phase 5, owner); before
   building it the owner registers the app with each provider and adds a
   privacy policy page, since provider review can take weeks.
4. PG-10 static mode on Pages and PG-09.4 end to end.
5. Website tests WS-10 (handoff below). User docs (owner, 2026-12-03):
   the pages live today stay as they are; feature worktrees no longer
   change `docs/wiki/` (AGENTS.md, D16), and every feature is written for
   the first stable release (WS-03.4).
6. Phase 0 criteria are all ticked (25 / 25): review Phase 0 against
    `12-phase-0.md`.
7. Settle the D12 memory panel details (needed for PF-02 in Phase 1) and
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

- Split-plan process (owner, 2026-12-05, `chore/split-plan-process`):
  26% of the weekly Claude limit went in one day (2026-12-04), so tasks
  now follow the owner's split-plan-skill, vendored in
  `.claude/skills/split-plan-skill/` (project scope, owner): a plan
  folder per task (`docs/plans/tasks/<feature>/`, README plus one file
  per part, checked by the skill's validator), a Model per part (`sonnet`
  only for mechanical parts, `opus` for the rest; a trial measured on the
  presentation task), parts fix their own CI failures before ending, the
  adviser reads files and end report lines instead of tabs and never
  polls, and a fresh adviser session after each fold (AGENTS.md,
  `tasks/README.md`). #436 merged. Owner, the same day: plans stay until
  the task is done, then move to `docs/plans/archive/<feature>/`; every
  part is a GitHub sub-issue (label `part`) under its feature issue, closed
  when the part is checked. Presentation and the command palette started:
  `worktrees/presentation-and-palette`, `feat/presentation-and-palette`,
  8 parts (#437 to #444, parts 1 and 6 on Sonnet).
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
- Columns and dialects (2026-12-04, #431 merged, worktree closed; issues
  #39, #34, #395, #240): 10 parts on one branch, e2e only in CI, tests in
  small files per feature (`columns-*.spec.ts`, `dialect-change.spec.ts`,
  `design-parity-*.spec.ts`). Built on the real editor from shared
  components (`features/tables-panel/`: the attributes row, enum values
  row, templates menu; the dialect menu): the attributes toggle and row
  (CO-04.2; the older `...` panel is gone), AI, = and unsigned badges
  (CO-04.3), enum values (CO-09.3), MySQL enums on the canvas (CO-09.4),
  PostgreSQL named enums with an Enums group (CO-09.5, new request
  `enums.get`), the empty enum issue (CO-09.6, rule `enum_without_values`),
  column templates (CO-21.1), the core's `dialect.change` with its report
  and the status bar's dialect menu (DB-14.1, DB-14.2, every inexact match
  listed). Owner decisions, each also changing the preview: auto
  increment on integer types only and MySQL unsigned on integer, decimal
  and float; a type change clears attributes the new type cannot have;
  the fitted width counts unsigned and the AI and = badges; `point` added
  to the preview's PostgreSQL types; the switch drops int display widths
  and bit, binary and varbinary sizes; DB-14.2 kept as written. Reworded
  to the preview and ticked again: CO-04.1, CO-05.1, CO-05.2, CO-08.1,
  CO-09.1. 14 criteria ticked (244 / 349). Left open: a switch's entry
  stays in Issues after the column's type is edited, until the next
  switch; the preview's comparison of a selected card still differs by
  the hidden "foreign key without an index" badge (validation rules).
- Preview fixes (2026-12-04, #434 merged, worktree closed; issues #395,
  #80, #89, #5): the owner's answers to the open questions, all fixed:
  template columns get ids of their own on the preview; Escape in a note
  saves its text on both canvases (shared `sticky-note.svelte`); Escape
  while a right-click menu opens only closes the menu on both canvases
  (`isInMenuOrDialog`); the preview matches Shift+1 by the key's place
  (Digit1), as the real canvas does, so fit to view works there at any
  time. The start page's sample cards are now "Design previews" with a
  "Preview" badge and a note that they show features not built yet and
  that the editor's current features are in your own diagrams (owner).
- Left open: the preview badges 6 sample tables with issues (and one
  selected card differs by the hidden "foreign key without an index"
  badge), the real canvas none until the validation rules are built;
  lines to a dragged table are not drawn while it is far from its saved
  place (they return on drop); on touch, a dragged table or note catches
  up with the finger only on its next move while the view scrolls; line
  labels hide below 25% zoom on the real canvas; the real command palette
  lacks the preview's view choices (NV-03, Next up 1); a dialect switch's
  Issues entry stays after the column's type is edited; PF-01.5 at 2,000
  tables and 15% went 1 to 6 ms over its 50 ms limit once on CI, and
  RL-09.2 (relationships.spec.ts) failed once (watch both for flakes).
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

- 2026-12-02: Owner found the real table node does not match the design
  preview (handles, grey new tables, selection frame). Added CV-19 (the
  canvas matches the preview, with a same-run screenshot comparison in
  CI) and TB-04.3 (the `auto` default table color), 5 criteria (155 /
  276); the rule is in AGENTS.md and `11-ui-architecture.md`. It leads
  Next up 2, with grid style and minimap. Close is running in
  `worktrees/close-diagram`.
- 2026-12-02: Close merged (#382), PG-08.7 ticked (156 / 276), worktree
  removed. The roadmap sync after #383 created issue #384 (CV-19). The
  design preview features worktree started (Next up 1) at the owner's
  request; the canvas parity task is Next up 2.
- 2026-12-02: The design preview grew by 35 features (#386, worktree
  removed). The owner put every one in Phase 1, pixel perfect, working and
  fast: 60 new criteria and 17 more features (CV-05 and NV-03 moved from
  Phase 2, DB-14 too; CV-20 to CV-24, TB-13, TB-14, CO-21, RL-12, GR-09,
  GR-10, SE-10, SE-11, NV-11 new), CV-19.3 tightened to pixel perfect for
  both samples, PF-01.5 added (156 / 336). Next up is now seven canvas
  slices, parity and speed first.
- 2026-12-02: Canvas parity and speed merged (#402): the pixel comparison
  of both preview samples and the speed check in CI (a required check);
  CV-07.1, CV-19.1, CV-19.2, TB-04.3, RL-08.1 and PF-01.4 ticked
  (160 / 336); the parity progress file folded and deleted; the roadmap
  issue numbers from the sync after #387 committed. Next up is selection
  and editing.
- 2026-12-02: Selection and editing merged (#404): the real canvas built
  from the design preview's components (`features/canvas-ui/`), every
  selection feature, every double-click as in the preview, file format
  version 2; 25 criteria ticked (178 / 334), 11 partly tested left for
  the next slices; SE-01 to SE-06, SE-08 to SE-11, NV-02, NV-09 and NV-11
  In progress; the selection progress file folded and deleted; the roadmap
  issue numbers from the sync after #403 committed. AGENTS.md: the real
  canvas matches the preview in every feature, built from shared
  components. Next up is groups and notes.
- 2026-12-02: Lasso speed fix merged (#406): PF-01.5 at 2,000 tables
  within the long-task budget again (`develop` had failed it in four of
  five runs after #404); nothing ticked; the lasso speed progress file
  folded and deleted. Next up is groups and notes.
- 2026-12-02: Linked files planned (owner): PG-08.8 (ask the browser to
  keep the app's storage) and PG-09.5 to PG-09.8 (a diagram opened from or
  saved to a file stays linked, and Save writes that file too, in Chrome
  and Edge) added to the acceptance criteria and the plan docs (04, 09,
  11, 02); Next up 7. Cloud storage in static mode planned for after
  the stable release (Phase 5, owner, D19): PG-11 Save as dialog, PG-12 to PG-15 Google Drive,
  OneDrive and SharePoint, Dropbox and GitHub, PG-16 opt-in providers;
  PG-10.2 now allows a connected provider. Criteria 178 / 340.
- 2026-12-03: Saving before the stable release planned (owner, D20):
  PG-11 Save as dialog (This device, Browser, Download) with the clickable
  save status and the first-visit question, PG-17 autosave for browser and
  linked files, PG-08.9 reopen the last diagram, PG-09.9 permission on the
  click, PG-09.10 open in this window or a new one (Phase 1, Next up 7);
  PG-18 install and offline, PG-19 merge changes made elsewhere, DM-12
  lock, EX-13 editable images and EX-14 the HTML file (Phase 4b). The
  cloud-synced folder note moved from PG-09.9 into WS-03.4. User docs are
  written for the first stable release (AGENTS.md, D16, 07-site.md,
  WS-03.4, Definition of Done). Criteria 178 / 350.
- 2026-12-03: Groups and notes merged (#421): groups and notes edited on
  the real canvas from the preview's components, the Tables list rebuilt
  as the preview's and virtualized; 25 criteria ticked (202 / 348),
  TB-08.1 and GR-08.1 dropped, TB-10.1 reworded and unticked; the groups
  and notes progress file folded and deleted. Next up is tables and view.
- 2026-12-03: Small parts (owner): every task is split into small parts in
  `docs/plans/tasks/<feature>.md`, one fresh headless session and one pull
  request per part, started and merged by the adviser (AGENTS.md, Small
  parts, one session each). The groups pan speed fix is the first task (3
  parts). Issues #26 and #79 closed as not planned.
- 2026-12-03: One branch per task (owner): every part commits and pushes to
  the task's branch and only the last part opens the pull request; the
  adviser starts each part in an Orca terminal tab the owner can watch.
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
