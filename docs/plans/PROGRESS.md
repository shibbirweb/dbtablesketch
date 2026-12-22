# Progress tracker

Where DBTableSketch stands, what is done and what is left. The plan is in
[README.md](README.md) and the phases in
[03-feature-scope.md](03-feature-scope.md); this file only tracks status.
Format copied from our SendMock project.

**Last updated:** 2026-12-22

## Current position

| | |
| --- | --- |
| **Stage** | Phase 1, the first beta (planning complete 2026-11-29; Phase 0 done, reviewed against its plan 2026-12-10, #512) |
| **Current phase** | Development resumed 2026-12-05 with the split-plan process (plan folders, a model per part, parts as GitHub sub-issues). Phase 0 merged (W1 to W10); Phase 1 canvas work under way: the real canvas matches the design preview slice by slice (latest: website tests, #501); work runs as small parts on one branch per task, each part a fresh session the adviser starts in an Orca tab (owner, 2026-12-03); the core handoff merged (#459: SQL on real databases, the import and export dialogs and image export on the real editor, crash recovery); saving merged (#480: Save as with This device, Browser or Download, linked folders and files, autosave, open choices, copy into a diagram); Help > About and newer files read-only merged (#489); offline after load and Pages deep links merged (#496: PG-10.1 and PG-10.2, so PG-10 has every criterion ticked); website tests merged (#501: WS-10.1 to WS-10.3, a Lighthouse budget on the landing page); `website live` green again (#505); Phase 0 reviewed against `12-phase-0.md` (#512: 83 promises, the doc's 22 out-of-date points fixed, 3 gaps filed as #513 to #515); D11 and D12 details decided 2026-12-10 (owner); the memory and performance panel merged (#523: PF-02.1 to PF-02.3); tables drawn as rectangles below 15% zoom on large diagrams merged (#529: PF-01.6, and a large diagram keeps its saved view); the acceptance check reads the Playwright, Rust and website test results merged (#536, review gap #514); the dialect criteria merged (#540: DB-04 to DB-08, a `?driver=` link, every built-in type found when typed); schema issues merged (#546: EX-12, the core's twelve issue codes tested, the Issues panel by table); hosted database dumps merged (#556: DB-03, Supabase, Neon, RDS and PlanetScale dumps import with their dialect); performance budgets merged (#557: PF-03, a 1 MB SQL import under 1 s and the bundle size checked in CI); locate and search merged (#570: CV-08, NV-07.1, reworded to the preview), the menu bar and left panel merged (#571: NV-05, NV-01.1, File > New diagram); notes export and tooltips merged (#572: SN-05, NV-06, a shared `InfoTooltip` on both pages), arrange and undo merged (#577: SE-10, SE-04, tests only); the light and dark theme merged (#581: TH-01, the warning and destructive colors the owner approved), keyboard layouts merged (#585: NV-09.2, shortcuts follow the printed character); the release workflows merged (#598: DR-04.1, DR-04.3, DR-04.4; Prepare release, Publish beta, Promote stable, Publish stable, dry runs checked); large diagram rendering merged (#591: PF-01.1, PF-01.2, PF-01.3, PF-01.5; the preview's Table names only card below 25%, the Issues panel windowed, line ends under 500 lines); keyboard and screen readers merged (#604: TH-04.1 to TH-04.5; Tab between tables with a pan, Enter opens the Tables list, F6 between regions, named tables, one live region for every change, axe on every screen and dialog in both themes); canvas pixel parity merged (#614: CV-19.3, CO-12.4, RL-08.2; the open table's Show comment fields and Show link details; CV-19.4 ticked in #625 with D7 taken, the index rows a recorded difference); a steady pan at 2,000 tables merged (#617, #623: PF-01.4 and PF-01.5 pass three runs in a row with no task over 50 ms, no budget raised); the design preview's extra warnings, fixes and link suggestion merged (#630 for #615: EX-12.4, EX-12.5, RL-01.3; three more core warnings, the Issues panel's one-click fixes, "Link to ...?" in the Tables list, a leaner issue badge); the landing page for the first beta merged (#636 for #280: WS-02.1 to WS-02.3; only what works today, no Self-host until the Docker image, the GitHub Pages guide removed from the docs and WS-05.2 unticked, owner 2026-12-12); a MariaDB diagram exports SQL again (#640 for #638, Q2 of the landing page plan); what is left for 0.1.0 is the owner's: the first beta (Next up 1), set aside by the owner on 2026-12-12 ("skip this for now, move on next"); the live site's Cloudflare Web Analytics stays on (owner, 2026-12-16), WS-02.2 reworded and ticked again (#739); milestone 0.2.0 (Phase 1b, server mode) started with spike #306: sqlparser-rs reads real MySQL and PostgreSQL dumps, D3's SQL DDL parsing row decided (sqlparser-rs with named workarounds); spike #307 done: D10's WASM build settings and D11's split and 2 MB gzip target confirmed; the Chromium jobs on Ubuntu 24.04 (#549); e2e runs only in CI, in five shards (#428); finished work is in [HISTORY.md](HISTORY.md) |
| **Latest release** | none |
| **Next release** | `0.1.0-beta.1`, the static mode editor, at the end of Phase 1 |
| **Blockers** | none |
| **Live preview** | https://shibbir.me/dbtablesketch/ (`shibbirweb.github.io/dbtablesketch/` redirects there) |
| **Feature acceptance** | 0 / 241 features accepted, 542 / 843 criteria ticked (Phase 0, Phase 1, Phase 1b and Phase 2 criteria written, Phase 2 in #852, 2026-12-19; #658, 2026-12-12; CR-04 ticked, #713, SV-01 ticked, #720, SV-03 and SV-04 ticked, #729, 2026-12-13; SV-07 but SV-07.6 ticked, #735, 2026-12-14; SV-06 and SV-07.6 ticked, #747, SV-05 and AC-01 ticked, #757, DM-03, DM-05.6 and DM-07 ticked, #773, SV-02 ticked, #765, 2026-12-16; SV-08 ticked, #781, AC-02 ticked, #785, DR-05 ticked, #790, SV-09 ticked, #795, DM-01, DM-08 but DM-08.3, DM-10 and DM-11 ticked, #813, DM-05 and DM-08.3 ticked, #801, WS-07 and WS-05.2 ticked, #821, 2026-12-17; CV-03.3 and CV-25 ticked, #832, RL-13 ticked, #840, 2026-12-18) |
| **Repository** | https://github.com/shibbirweb/dbtablesketch (public; `develop` is the default branch, `main` created from the same first commit `c0ae25f`; both protected by the "Core Protection" ruleset since W10) |
| **Roadmap** | 339 issues (328 features, 11 tasks; PLAN-05 #650 added 2026-12-12) in 7 milestones on the [project board](https://github.com/users/shibbirweb/projects/8), synced by `scripts/roadmap/sync.ts`; board Status follows the acceptance status (#358): 179 Todo, 154 In Progress, 5 Done (PG-11 to PG-16 added as #409 to #414, 2026-12-02; PG-17 to PG-19, DM-12, EX-13 and EX-14 as #415 to #420, 2026-12-03) |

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

1. Milestone 0.1.0, what is left (owner, 2026-12-11 and 2026-12-12:
    "continue one by one"). Every criterion is ticked but one, the
    owner's (WS-02.2 reworded for the host's Cloudflare Web
    Analytics, which the owner keeps on, and ticked again, #739,
    2026-12-16):
    - DR-04.2, the first beta: the owner's step (optional
      `RELEASE_TOKEN` secret, Prepare release with `dry_run`, then
      `bump: minor`, merge the release pull request); then the
      accept-after-beta fold.
    - WS-05.2 (the Install with AI prompt) merged with WS-07 (#821): it
      shows, with the landing page's Self-host button and Docker quick
      start tab, once a release has a Docker image (owner, 2026-12-12).
      WS-03.4 belongs to 1.0.0 (the user docs).
    Follow-ups for the owner if wanted: Q4 of the archived
    `preview-warnings` (the real core's `optional_mismatch` on the online
    shop's products.category_id, a rule the preview lacks: give the
    preview the warning, or leave it; the comparisons leave out the
    products badge until then, D8); on the real page Tab has no table to
    enter from when none is drawn, and notes and group headers keep page
    order among the tables (TH-04 part 3); the preview's key handling
    onto `matchesShortcut`; field outlines and focus ring contrast, WCAG
    1.4.11 (TH-04 D9); picking the Pan tool with about 500 tables mounted
    costs one frame of up to about 43 ms of style and layout on a slow
    runner (archived `steady-pan-speed` F19). PF-03.1's 1 MB import
    and the 2,000-table pans at 15% and 35% now have budgets from the
    worst CI measurements (#824 for #694, the owner's choice on
    2026-12-17 and 2026-12-18).
    Owner's canvas report of 2026-12-18: lines crossing the view and the
    Optimized view switch merged (#832, CV-03.3, CV-25), and relationship
    line colors merged (#840, RL-13). Notes for the owner: a colored line
    that shares its ends with other lines differs from the preview by
    about 11 anti-aliased pixels (the parity test compares a line with
    ends of its own), and in a small window the expanded relationship
    popup can cover the Undo button (the approved design).
2. Milestone 0.2.0, Phase 1b (server mode), started 2026-12-12 while
    the owner's 0.1.0 steps wait (owner: "skip this for now, move on
    next"). Spike #306 done (D3 SQL DDL parsing: sqlparser-rs with named
    workarounds, `archive/sqlparser-coverage/`). Spike #307 done (D10,
    D11: `[profile.wasm-release]`, no `wasm-opt`, gzip is what Pages
    serves, the split kept with `import.wasm` prefetched when idle,
    `core.wasm` about 230 to 690 KB and `import.wasm` about 530 KB gzip,
    `archive/wasm-bundle-size/`). The Phase 1b criteria merged (#658
    for PLAN-05 #650, seven parts, `archive/phase-1b-criteria/`): 182
    criteria for the 20 features, D3's server crates and D6 decided.
    Building in the plan's order (UI first, then the Rust core swapped
    in, then the server). CR-03, the Rust core crate, in tasks: the model
    and file format merged (#663: CR-03.1, CR-03.2, CR-03.11; serde
    model, reader with upgrades, newer files read-only, a small schema
    checker, CI checks for I/O crates, a WebAssembly build and crate
    licenses). The session and editing task merged (#670: the protocol
    envelope, session requests, all 48 operations with undo and redo; a
    native harness runs the conformance suite in the Ubuntu `rust` job,
    84 of 116 checks pass, none fail, and `passing-checks.txt` may only
    grow). Validation, viewing and search merged (#675: 15 rules and the
    `issues` event, render data and every viewing request, the viewport
    subscription, search; CR-03.4 and CR-03.9 proved on shared fixtures in
    `packages/core-protocol/fixtures/` that both cores' tests read; 101 of
    116 checks pass natively). SQL import merged (#681: import requests
    and jobs with progress and cancel, JSON and SQL import, `open` of
    SQL, sqlparser pinned `=0.64.0` with a CI check; the reader reads
    sqlparser's tokens, D3 reworded; all 13 SQL fixtures give the
    TypeScript payload; CR-03.5, CR-03.6, CR-03.12; 107 of 116 checks
    pass natively). Export merged (#686: `export` with scope and
    options, JSON, DBML and SQL for MySQL and PostgreSQL, `clipboard.copy`;
    CR-03.7 and CR-03.8 proved byte for byte on shared fixtures in
    `packages/core-protocol/fixtures/export/`; 114 of 116 checks pass
    natively). The catalog, auto layout and generated types merged
    (#693: `catalog.get`, `layout.auto` with the preview's tidy layout,
    every protocol type generated from Rust with `ts-rs` behind a
    `typescript` feature and checked in CI; 116 of 116 checks pass
    natively with none skipped): CR-03 has all 13 criteria ticked (it
    stays In progress until the beta, as every feature does). The
    PF-01.5 margin task merged (#700 for #694: the grid and minimap stop
    repainting on every pan frame; the 2,000-table 15% pans still miss on
    the slowest runners; #824 then set their budgets from CI measurements,
    the owner's choice, and closed #694). The
    core as WebAssembly merged (#713 for #253: the app runs the Rust core
    as `core.wasm` in its worker and `import.wasm` in an import worker
    loaded at idle, with crash and time limit recovery; the TypeScript
    core kept only as the tests' reference, out of the build by a CI
    check; WASM size budgets; CR-04 has all 12 criteria ticked). The
    Rust server merged (#720 for #263: `crates/dbtablesketch-server`, one
    `dbtablesketch` binary with settings, stable API errors, headers,
    request logs, the embedded app, the SQLite app database, health, the
    first-run redirect to `/setup` and graceful shutdown; SV-01 has all
    12 criteria ticked). First-run setup, accounts and sessions merged (#729 for #265 and
    #266: `/setup` and `/login` in the server build, argon2id passwords,
    cookie sessions, guards, rate limit, `reset-password`; SV-03 and
    SV-04 have every criterion ticked). SQLite by default, PostgreSQL
    optional merged (#735 for #269: `DBTABLESKETCH_DATABASE_URL` and the
    connect wait, two migration folders, PostgreSQL adapters for every
    port, the server tests run again on PostgreSQL 15 in CI; SV-07 has 7
    of 8 criteria ticked, SV-07.6's 50 concurrent saves is written in
    SV-06's task). Server storage with autosave merged (#747 for #268:
    diagrams per user with revisions on both databases, the
    `/api/diagrams` API with thumbnails, the editor's `ServerStorage`,
    autosave on a hidden tab, the revision conflict question and "not
    saved" with a retry; SV-06 has all 14 criteria ticked, and SV-07.6).
    Instance settings, sign-up and the account page merged (#757 for
    #267 and #230, one task: SV-05 and AC-01 have every criterion ticked;
    `/settings/instance` shows only Public sign-up until SV-08, D10 of
    its plan). Saving and new diagrams in server mode merged (#773 for
    #110, #107 and #112, one task: the server build saves only to the
    server, file format 6, autosave per diagram, the launchpad; DM-03
    and DM-07 have every criterion ticked, and DM-05.6). The Docker
    image merged (#765 for #264: `ghcr.io/shibbirweb/dbtablesketch` for
    amd64 and arm64 from the publish workflows, a distroless non-root
    image with `/data`, port 8080 and a health check, CI's image checks,
    restart and smoke spec, a size budget; SV-02 has every criterion
    ticked; the first image comes with the first release). The update
    check merged (#781 for #270: `off`, `manual` or `daily` on
    `/settings/instance`, the admin only, GitHub's Releases API at most
    once a day, the offer with its notes as text and the upgrade
    command; SV-08 has every criterion ticked). Delete account merged
    (#785 for #231: a member deletes their account and diagrams from
    `/settings/account` after typing their email and password, in one
    transaction; the admin cannot; AC-02 has every criterion ticked). The release build merged (#790 for
    #276: every published release carries the server for Linux x86_64
    and ARM, macOS Apple silicon and Intel, and Windows, each built and
    smoke-tested on its own runner, with `SHA256SUMS`,
    `release-manifest.json` and build provenance attestations; Publish
    beta and Publish stable call `release.yml`, which pushes the image
    only after every build passed; DR-05 has every criterion ticked; the
    first assets come with the first release). The source code link
    merged (#795 for #271: every source link names the exact source of
    the running build, `DBTABLESKETCH_SOURCE_URL` for a modified one, a
    footer on the dashboard, `/login` and `/setup`; SV-09 has every
    criterion ticked). The server dashboard merged (#813 for #103, #108,
    #105 and #106, one task: cards with thumbnails, sort, favorites, the
    card menu with Edit, Make a copy and Delete, a virtualized grid and
    the editor's thumbnail upload; DM-01, DM-10 and DM-11 have every
    criterion ticked, DM-08 all but DM-08.3, whose Diagram settings half
    is DM-05's part 2, D2). The Diagram settings dialog merged (#801
    for #112: one shared dialog on the design preview and the real
    editor, Apply as one undo step, the default table color and column
    type with a params check, comments collapsed for everyone, a rename
    keeping `/d/<id>`; DM-05 and DM-08 have every criterion ticked).
    The Download page merged (#821 for #285 and #283: the site build
    picks the shown release and checks its manifest, `/download/` with
    Docker first and the binaries by OS, the visitor's OS first, the
    Install with AI prompt, the landing page's Self-host button and
    quick start tabs, a published release rebuilding the site; none of
    it shows until a release has a manifest; WS-07 and WS-05 have every
    criterion ticked). Every Phase 1b criterion is ticked; what is left
    is the owner's first beta (DR-04.2), which also makes the Download
    page and Self-host appear. The writer
    should refuse a document that breaks the schema as `writeDiagramFile`
    does. Owner points from #307 (adviser's defaults
    meanwhile): the DBML parser lives where code mode runs (D15); brotli
    through a Cloudflare rule not tried (gzip assumed).
3. Milestone 0.3.0, Phase 2 (sharing, history, formats and code mode),
    started 2026-12-19 while the owner's first beta waits (owner: "ok
    then skip for now. continue the building"; the optional
    `RELEASE_TOKEN` skipped too). Its criteria merged (#852 for PLAN-06
    #842, nine parts, `archive/phase-2-criteria/`): 299 criteria for 64
    features, two new IDs (DB-15 SQL Server, IM-16 Import from GitHub),
    new acceptance files `04-code-mode.md` and `05-sharing-teams.md`,
    decisions D6 to D52 of that plan (share ids, the `/draw` playground,
    snapshot links, versions, the docs view routes, `dbml_text` in file
    format 7). Spike #308 done: code mode gets our own lossless DBML
    parser on `logos` and `rowan` in `core.wasm` (D15,
    `archive/dbml-rs-spike/`). Paused by the owner on
    2026-12-19 and resumed on 2026-12-22 ("continue with Phase 2").
    Building goes feature by feature in the plan's order, first what
    needs no new screen. In work: MariaDB as its own dialect (DB-02,
    DB-11; #864, `tasks/mariadb-dialect/` on its branch); then SQLite
    (DB-10). Waiting for the owner: the first
    beta (DR-04.2); the design preview's AdonisJS choice (5 and 4 to 7
    and 6, EX-05.2); and a look at the new screens the Phase 2 criteria
    send to the design preview first (the docs view, the Share menu and
    dialogs, the shared view, Save to account, snapshot links, the
    History panel, the right panel's tabs, the code editor).
4. #513 (Dependabot security updates) moved to milestone 1.0.0: the
    owner turns it on after the 1.0.0 release (owner, 2026-12-11).
    Dependabot pull requests are redone as our own (owner, 2026-12-10;
    CodeQL never analyzes their branches).
D3's other rows and D6 (Phase 1b, before the server) and D8 (Phase 4) can wait.

## Decisions so far

See [04-decisions.md](04-decisions.md). Decided: Rust backend (D2), all
features free (D2a), AGPL-3.0 (D1), shared Rust core as WASM (D4), Svelte 5 +
Svelte Flow (D5), name DBTableSketch (D9), static and server modes (D10),
storage model (D7), memory panel (D12, details 2026-12-10), rendering (D11, 2026-12-10), shadcn-svelte (D13), UI first
(D14), cloud storage in static mode (D19), saving in static mode (D20), code mode in Phase 2 (D15), website following SendMock in Svelte
(D16), architecture (D17), Bun (D18), releases following SendMock
(`08-releases.md`). D3 SQL DDL parsing (sqlparser-rs, spike #306, 2026-12-12). Open: D3's other crates, D6 app database, D8 AI provider.

## Resume here

Only what is open or needed next. Finished work and older log lines are
in [HISTORY.md](HISTORY.md).

- Phase 2 building started (owner, 2026-12-22). Open: MariaDB as its own
  dialect (#864 for #51 and #237, branch `feat/mariadb-dialect`, part
  issues #860 to #863, part 1 running) and the GitHub Actions update
  (`chore/github-actions-update` for #310, Dependabot's #859 redone).
- Phase 2 criteria merged and folded (#852 for PLAN-06 #842, part
  issues #843 to #851, parts 1 to 8 on Opus, part 9 on Sonnet; plan in
  `archive/phase-2-criteria/`): 299 unticked criteria for 64 features,
  0 / 241 features and 542 / 843 criteria; the roadmap sync created the
  issues for DB-15 and IM-16. Part 5's commit hit a GitHub outage
  (checkout could not reach github.com), re-run green; CodeQL passed
  again on the next part.
- The dbml-rs spike done and folded (#308, part issues #853 and #854,
  both on Opus; code on `spike/dbml-rs-spike`, never merged; plan and
  `findings.md` in `archive/dbml-rs-spike/`): `dbml-rs` 1.0.1 parses 40
  of 53 Phase 2 constructs, keeps no comments, has no error recovery, a
  quadratic checker and adds 75 to 102 KB gzip over `coreGzipBytes`; D15
  now says our own lossless parser on `logos` and `rowan` (13 KB gzip,
  about 20 ms for tokens and tree of 2,000 tables in WebAssembly) in
  `core.wasm`, D11's parser line too.

- Relationship line colors merged and folded (#840 for #836, part
  issues #837 to #839, all on Opus; plan in
  `archive/relationship-line-colors/`, choices in its D1 to D5): the
  relationship popup's expanded options offer Line color, Default and
  the 12 table colors, on both canvases (the owner approved the preview
  first, D1); `relationship.update` saves the palette's hex in
  `relationship.color` as one undo step, no core or format change (D2);
  a colored line keeps its color hovered and selected (D3), drawn with
  the theme token on Svelte Flow's lines, the plain lines and in PNG and
  SVG export, both styles. PG-11.2 (Save as shortcut) flaked once.
  Left: only the owner's first beta (DR-04.2).
- Lines crossing the view and the Optimized view switch merged and
  folded (#832 for #3 and #827, part issues #828 to #831, #833, #834,
  all on Opus; plan and `measurements.md` in
  `archive/canvas-lines-and-detail/`, choices in its D1 to D6): the core
  and the TypeScript core send lines whose span meets the view with both
  ends as stubs, and the Svelte Flow patch keeps them drawn (CV-03.3);
  Preferences' View section with Optimized view, per browser, also in
  the server build (the owner approved the preview first, D1); tables
  keep every row by default, the levels of detail and rectangles only
  with it on (CV-25); PF-01.2 and PF-01.4 to PF-01.6 reworded "with
  Optimized view on". Full tables got lighter to pan (D5: Svelte Flow's
  handles only on a hovered or selected table, resting dots unpainted
  below 50%); the default view's budgets come from 11 CI runs (D6: 100%
  and 35% at 50 ms and 0.1, 15% at 160 ms and 0.42, the owner chose to
  budget 15% as it is).
- The performance budgets fix merged and folded (#824 for #694, part
  issues #823 and #825, both on Opus; plan and `measurements.md` in
  `archive/canvas-budget-2000/`, choices in its D1 to D3): from 172 job
  attempts over 2026-12-16 and 17, the 2,000-table pans got their own
  budgets (15%: 110 ms and 25% dropped; 35%: 80 ms), the 1 MB import
  1350 ms (worst 1224); every other budget unchanged; PF-01.4, PF-01.5
  and PF-03.1 reworded to read the budgets file. In the window the
  canvas failures drop from 44 job attempts to 1.
- The Download page merged and folded (#821 for #285 and #283, part
  issues #816 to #820, all on Opus; plan in `archive/download-page/`,
  choices in its D1 to D6): `website/scripts/fetch-shown-release.ts`
  writes the checked shown release (or null) before the build, with
  DR-05's `releaseAssetProblems`; `/download/` is removed after the
  build without a release (D4); fixture builds `with-release` and
  `without-release` as Playwright projects (D2); the Install with AI
  prompt from one source on `/download/` and the getting started page
  through a remark plugin for the `.md` tag (D3, D6); the new required
  job `release site` runs `gh workflow run website.yml --ref develop`,
  and both publish workflows grant `actions: write` for it. The adviser
  first thought WS-07 waited for the beta; its criteria test on fixture
  releases.
- The Diagram settings dialog merged and folded (#801 for #112, part
  issues #797 to #800, all on Opus; plan in `archive/diagram-settings/`,
  choices in its D1 to D5): one `canvas-ui` view on both canvases (the
  owner's go-ahead on the preview's dialog, D1), values read with
  serialize and `readDiagramFile` and applied as one undo step, Apply
  disabled for a blank name (DM-08.3, D2) or params a type does not
  allow (D4), `comments_collapsed` in `diagram.summary` hiding comments
  without changing the remembered Show comments choice, a rename
  keeping `/d/<id>`. The preview's own canvas does not follow the
  defaults or the comments switch (D3, D5: the owner's call). PF-01.5
  at 2,000 tables and PF-03.1 missed on most first runs, also on the
  commit before the task: slow runners, passing on re-runs.
- Next: the owner's first beta (DR-04.2), then the accept-after-beta
  fold. After the release, check that `release site` started
  `website.yml` and that the live site shows `/download/` and the
  Self-host button.
- The server dashboard merged and folded (#813 for #103, #108, #105 and
  #106, part issues #803 to #812, all on Opus; plan in
  `archive/server-dashboard/`, choices in its D1 to D3): the favorite
  routes, `DashboardState` (sort per browser, `?view=favorites`), cards
  with thumbnail or placeholder, star, menu (Open, Open in a new tab,
  Edit, Make a copy also into another diagram, Delete) and a short
  screen reader name, the first-use state, a virtualized grid (every
  card drawn up to 24), and the editor's WebP thumbnail after server
  saves (at most once a minute and once on leaving). The Edit and Make
  a copy dialogs load on demand: the static first load is 209280 of
  its 210000 byte budget.
- SV-09 merged and folded (#795 for #271, part issues #792 to #794,
  all on Opus; plan in `archive/source-code-link/`, choices in its D1
  and D2): the source link rule in both languages (a tag link only when
  the build's commit carries `v<version>`, since Pages builds every
  `develop` push on `beta`), the build values (`PUBLIC_APP_COMMIT`,
  `PUBLIC_APP_RELEASE_TAG`, `DBTABLESKETCH_COMMIT`,
  `DBTABLESKETCH_RELEASE_TAG`), `DBTABLESKETCH_SOURCE_URL`, `source_url`
  in the public answer, the footer. Part 3 first slowed PF-01.5 and
  PF-03.1 on every run; keeping the static build's link a plain
  constant fixed it, no budget raised.
- AC-02 merged and folded (#785 for #231, part issues #782 to #784,
  all on Opus; plan in `archive/delete-account/`, choices in its D1 to
  D5): `UserRepository::delete_account` (sessions, diagrams, then the
  user, one transaction; a test trigger proves all or nothing),
  `DELETE /api/account` (the admin refused with 409 `last_admin`, then
  the typed email, 422 `confirmation_mismatch`, then the password,
  `wrong_password` counted as a failed sign-in), and the Delete account
  dialog with the diagram count on `/settings/account`.
- DR-05 merged and folded (#790 for #276, part issues #786 to #789,
  all on Opus; plan in `archive/release-build/`, choices in its D1 to
  D14): `scripts/release/release-assets.ts` (targets, names, packing
  with the system `tar`, `SHA256SUMS`, the manifest and its schema,
  the tag check, the plan), `smoke-test-binary.ts`, `release.yml`
  (`release changes`, `release app`, `release build (<target>)` x5 on
  native runners, `release publish`, `release verify`, `release docker
  image / ...` calling `docker.yml`, `release passed`; every one now a
  required check, D6 superseded; no-ops on `ubuntu-latest` when the
  release files did not change, D7). Nothing is attached until the
  first release; a run by hand for a tag rebuilds and replaces its
  assets (D12 to D14, CodeQL's cache poisoning alerts fixed).
- SV-08 merged and folded (#781 for #270, part issues #776 to #780,
  all on Opus; plan in `archive/update-check/`, choices in its D1 to
  D9): the server's channel from `DBTABLESKETCH_CHANNEL` at build time
  (`dev` never asks), hand-parsed versions, the `ReleaseSource` port
  with a GitHub adapter on `hyper-rustls` with native roots, `GET` and
  `POST /api/instance/update-check` for the admin only (24 hour cache,
  no retry after a failure until a click or the next daily check), the
  daily check on a `CheckTimer` port (hourly beat, aborted after
  `serve`), the Updates section with the mode radios, and
  `DBTABLESKETCH_INSTALL_METHOD=docker` in the image (its own image
  check). No test calls the real GitHub (D3).
- SV-02 merged and folded (#765 for #264, part issues #759 to #764, all on
  Opus; plan in `archive/docker-image/`, choices in its D1 to D14):
  `dbtablesketch healthcheck` (exit 1 on any failure, D5), the
  `Dockerfile` (builder `rust:1.100.1-slim-bookworm`, runtime
  `gcr.io/distroless/cc-debian12:nonroot`, user 65532, `/data`, port
  8080, OCI labels, `APP_CHANNEL` build argument), `docker.yml` (jobs
  `docker changes`, `docker image`, `docker release (linux/amd64)`,
  `docker release (linux/arm64)`, `docker release manifest`, `docker
  passed`, all six now required): the image's configuration checks, a
  restart on the same volume, the Playwright smoke spec against `docker
  run -p 8080:8080 -v <volume>:/data` (`apps/web/tests/docker/`, the
  `docker` suite in `acceptance.ts`), the size budget (17,670,000 bytes
  gzip level 9, `docker-image-size.ts`); the publish workflows call
  `docker.yml` (`workflow_call`, D10, D11), which pushes tags from
  `scripts/release/docker-tags.ts` and dry-runs both architectures on
  pull requests that change the release files. No image is published
  until the first release (the owner's DR-04.2).
- Saving and new diagrams in server mode merged and folded (#773 for
  #110, #107 and #112, part issues #766 to #772, all on Opus; plan in
  `archive/server-saving/`, choices in its D1 to D8). The server build
  saves only to the server (no Save as, first-visit question, save
  places or Preferences there, D2, D5); file format 6 keeps
  `autosave_seconds` (null is off), 20 on a new diagram; Diagram
  settings has the Autosave switch and 20 seconds, 1 minute or 5
  minutes (server mode only); leaving the editor saves first with
  autosave on and asks with it off; server saves go one at a time; New
  diagram opens the launchpad (Empty, Import SQL, Open a file, and
  files dropped on the start page), created on the server before the
  editor opens. Left as it is: the start page's Open file button in
  server mode still opens a file in the editor (DM-07 does not name
  it).
- SV-05 and AC-01 merged and folded as one task (#757, part
  issues #750 to #756 under #267, all on Opus; plan in
  `archive/instance-settings-and-accounts/`, choices in its D1 to D10):
  instance settings one row per key (`sign_up_open`, `update_check`)
  with the admin's API and `/settings/instance`, `GET
  /api/instance/public`, sign-up (`/sign-up`, closed by default, one
  account per email, clashes counted by the sign-in limit), the account
  API and `/settings/account` (name, email with the current password,
  password keeping only this session, sign out everywhere), and
  `DBTABLESKETCH_MAX_DIAGRAM_BYTES` (64 MiB, 413 `diagram_too_large`,
  replacing server-storage's D8). Left for later: the update check
  control on `/settings/instance` (SV-08, D10), `source_url` in the
  public answer (SV-09.3, D3), delete account (AC-02).
- SV-06 merged and folded (#747 for #268, part issues #740 to
  #746, all on Opus; plan in `archive/server-storage/`, choices in its D1
  to D22). The server stores diagrams per user (`diagrams`,
  `diagram_favorites`, `diagram_thumbnails`, migrations 0004 to 0006 in
  both folders) behind `DiagramRepository`; `POST`, `GET`, `PUT
  ?base_revision=`, `DELETE` and the list on `/api/diagrams`, the
  document as the body and stored byte for byte (D7, 32 MiB limit D8),
  thumbnails up to 256 KiB. The server build's editor saves through
  `ServerStorage` (revision kept in the adapter, D13), saves at once on a
  hidden tab, asks Reload or Save as a copy on a conflict and shows "not
  saved" with the reason and a 20 s retry. Left for later tasks: the
  dashboard (DM-01), the editor's thumbnail upload (DM-01.6). The WS-02.2 fix folded the same day (#739, #748): the
  owner keeps Cloudflare Web Analytics on.
- For the owner (not blocking; details in HISTORY.md and the archived
  plans): the first beta (DR-04.2, Next up 1); #513 Dependabot
  security updates after 1.0.0; the adviser's choices each archived plan
  records (for example `landing-page` D3 to D9, `canvas-pixel-parity`
  D7, `low-zoom-drawing` D3). Flakes re-run once: RL-09.2 (failing
  most runs on 2026-12-17 and 18), SE-04.1, SE-10.1, an apt 403 while
  installing Playwright, `rust (macos-latest)` cancelled waiting for a
  runner.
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

- 2026-12-16: The owner resumed work and keeps Cloudflare Web Analytics
  on. WS-02.2 reworded and its test allows only the beacon (#739 for
  #737, one part on Sonnet); `website live` green, WS-02.2 ticked again,
  417 / 537; the plan archived. SV-06 planned in seven parts (#747).
- 2026-12-16: Server storage with autosave merged (#747 for #268, seven
  parts on Opus): SV-06.1 to SV-06.14 and SV-07.6 ticked, 432 / 537; the
  plan archived. Finished bullets and log lines from 2026-12-13 and
  earlier moved to HISTORY.md. SV-05 next.
- 2026-12-16: Instance settings, sign-up and the account page merged
  (#757 for #267 and #230, seven parts on Opus): SV-05.1 to SV-05.8
  and AC-01.1 to AC-01.8 ticked, 448 / 537; the plan archived. SV-02
  next.
- 2026-12-16: Saving and new diagrams in server mode merged (#773 for
  #110, #107 and #112, seven parts on Opus): DM-03.1 to DM-03.7,
  DM-05.6 and DM-07.1 to DM-07.6 ticked, 462 / 537; the plan archived.
  SV-02 (#765) runs its last part; the 2026-12-14 log line moved to
  HISTORY.md.
- 2026-12-16: The Docker image merged (#765 for #264, six parts on
  Opus, part 6 before part 4 by D13): SV-02.1 to SV-02.9 ticked,
  471 / 537; the six Docker jobs made required; the plan archived.
  SV-08 next.
- 2026-12-17: The update check merged (#781 for #270, five parts on
  Opus): SV-08.1 to SV-08.8 ticked, 479 / 537; the plan archived. On
  the owner's ask, independent tasks run in parallel worktrees: AC-02
  (#785) and DR-05 (#790) started; SV-09 next.
- 2026-12-17: Delete account merged (#785 for #231, three parts on
  Opus): AC-02.1 to AC-02.5 ticked, 484 / 537; the plan archived. SV-09
  (#795) waits on `performance` re-runs; DR-05 (#790) runs part 4. A
  Docker Hub outage failed image pulls on every branch for about an
  hour (re-run once it answered).
- 2026-12-17: The release build merged (#790 for #276, four parts on
  Opus): DR-05.1 to DR-05.9 ticked, 493 / 537; every new `release` job
  required; the plan archived (folded with AC-02 in one pull request).
  SV-09's part 3 is back in a session for a performance regression it
  caused.
- 2026-12-17: The source code link merged (#795 for #271, three parts
  on Opus): SV-09.1 to SV-09.3 ticked, 496 / 537; the plan archived.
  DM-05 (#801) waits for the owner's review of part 1; the dashboard
  starts next.
- 2026-12-17: The server dashboard merged (#813 for #103, #108, #105
  and #106, ten parts on Opus): DM-01.1 to DM-01.8, DM-08 but DM-08.3,
  DM-10.1 to DM-10.4 and DM-11.1 to DM-11.6 ticked, 518 / 537; the plan
  archived; the SV-07 bullet moved to HISTORY.md. DM-05 (#801) still
  waits for the owner's review of part 1.
- 2026-12-17: The Diagram settings dialog merged (#801 for #112, four
  parts on Opus): DM-05.1 to DM-05.5, DM-05.7 and DM-08.3 ticked,
  525 / 537; DM-05 and DM-08 have every criterion ticked; the plan
  archived. WS-07 waits for the owner's first beta.
- 2026-12-17: The Download page merged (#821 for #285 and #283, five
  parts on Opus): WS-07.1 to WS-07.9 and WS-05.2 ticked, 535 / 537;
  the plan archived; `release site` made a required check. Left: the
  owner's first beta (DR-04.2) and WS-03.4 at 1.0.0.
- 2026-12-18: The performance budgets fix merged (#824 for #694, two
  parts on Opus; the owner chose to widen from CI measurements): the
  2,000-table 15% and 35% pans and the 1 MB import have budgets set from
  the worst of 172 job attempts; #694 closed; the plan archived. Left:
  the owner's first beta.
- 2026-12-18: Lines crossing the view and the Optimized view switch
  merged (#832 for #3 and #827, six parts on Opus): CV-03.3 and CV-25.1
  to CV-25.4 ticked, 539 / 541; the default view's budgets from 11 CI
  runs; the plan archived, the ticked criteria name #832. Next:
  relationship line colors.
- 2026-12-18: Relationship line colors merged (#840 for #836, three
  parts on Opus): RL-13.1 to RL-13.3 ticked, 542 / 544; the owner
  approved the preview first; the plan archived. Left: the owner's
  first beta (DR-04.2).
- 2026-12-19: Phase 2 (milestone 0.3.0) started while the owner's beta
  waits: PLAN-06 (#842, #852) writes its criteria in nine parts, part 1
  done (45 criteria, DB-15 SQL Server new). The dbml-rs spike (#308, two
  parts on Opus) recommends our own lossless DBML parser on `logos` and
  `rowan` in `core.wasm`; D15 and `05-code-mode.md` updated, the plan
  archived.
- 2026-12-19: The Phase 2 criteria merged (#852 for #842, nine parts):
  299 criteria for 64 features, 542 / 843; the plan archived. Paused
  here by the owner; next on resume: the owner's first beta, the
  AdonisJS preview choice and the new preview screens, then building.
- 2026-12-22: The owner resumed work with Phase 2. MariaDB as its own
  dialect planned in four parts (#864 for #51 and #237). Dependabot's
  #859 redone as our own update for #310: `taiki-e/install-action`
  2.91.3 and `actions/upload-pages-artifact` 5.0.1, each pinned to its
  tag's commit.
