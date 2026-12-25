# Progress tracker

Where DBTableSketch stands, what is done and what is left. The plan is in
[README.md](README.md) and the phases in
[03-feature-scope.md](03-feature-scope.md); this file only tracks status.
Format copied from our SendMock project.

**Last updated:** 2026-12-26

## Current position

| | |
| --- | --- |
| **Stage** | Phase 2, milestone 0.3.0; the first beta is out since 2026-12-24 (planning complete 2026-11-29; Phase 0 done, reviewed against its plan 2026-12-10, #512) |
| **Current phase** | Development resumed 2026-12-05 with the split-plan process (plan folders, a model per part, parts as GitHub sub-issues). Phase 0 merged (W1 to W10); Phase 1 canvas work under way: the real canvas matches the design preview slice by slice (latest: website tests, #501); work runs as small parts on one branch per task, each part a fresh session the adviser starts in an Orca tab (owner, 2026-12-03); the core handoff merged (#459: SQL on real databases, the import and export dialogs and image export on the real editor, crash recovery); saving merged (#480: Save as with This device, Browser or Download, linked folders and files, autosave, open choices, copy into a diagram); Help > About and newer files read-only merged (#489); offline after load and Pages deep links merged (#496: PG-10.1 and PG-10.2, so PG-10 has every criterion ticked); website tests merged (#501: WS-10.1 to WS-10.3, a Lighthouse budget on the landing page); `website live` green again (#505); Phase 0 reviewed against `12-phase-0.md` (#512: 83 promises, the doc's 22 out-of-date points fixed, 3 gaps filed as #513 to #515); D11 and D12 details decided 2026-12-10 (owner); the memory and performance panel merged (#523: PF-02.1 to PF-02.3); tables drawn as rectangles below 15% zoom on large diagrams merged (#529: PF-01.6, and a large diagram keeps its saved view); the acceptance check reads the Playwright, Rust and website test results merged (#536, review gap #514); the dialect criteria merged (#540: DB-04 to DB-08, a `?driver=` link, every built-in type found when typed); schema issues merged (#546: EX-12, the core's twelve issue codes tested, the Issues panel by table); hosted database dumps merged (#556: DB-03, Supabase, Neon, RDS and PlanetScale dumps import with their dialect); performance budgets merged (#557: PF-03, a 1 MB SQL import under 1 s and the bundle size checked in CI); locate and search merged (#570: CV-08, NV-07.1, reworded to the preview), the menu bar and left panel merged (#571: NV-05, NV-01.1, File > New diagram); notes export and tooltips merged (#572: SN-05, NV-06, a shared `InfoTooltip` on both pages), arrange and undo merged (#577: SE-10, SE-04, tests only); the light and dark theme merged (#581: TH-01, the warning and destructive colors the owner approved), keyboard layouts merged (#585: NV-09.2, shortcuts follow the printed character); the release workflows merged (#598: DR-04.1, DR-04.3, DR-04.4; Prepare release, Publish beta, Promote stable, Publish stable, dry runs checked); large diagram rendering merged (#591: PF-01.1, PF-01.2, PF-01.3, PF-01.5; the preview's Table names only card below 25%, the Issues panel windowed, line ends under 500 lines); keyboard and screen readers merged (#604: TH-04.1 to TH-04.5; Tab between tables with a pan, Enter opens the Tables list, F6 between regions, named tables, one live region for every change, axe on every screen and dialog in both themes); canvas pixel parity merged (#614: CV-19.3, CO-12.4, RL-08.2; the open table's Show comment fields and Show link details; CV-19.4 ticked in #625 with D7 taken, the index rows a recorded difference); a steady pan at 2,000 tables merged (#617, #623: PF-01.4 and PF-01.5 pass three runs in a row with no task over 50 ms, no budget raised); the design preview's extra warnings, fixes and link suggestion merged (#630 for #615: EX-12.4, EX-12.5, RL-01.3; three more core warnings, the Issues panel's one-click fixes, "Link to ...?" in the Tables list, a leaner issue badge); the landing page for the first beta merged (#636 for #280: WS-02.1 to WS-02.3; only what works today, no Self-host until the Docker image, the GitHub Pages guide removed from the docs and WS-05.2 unticked, owner 2026-12-12); a MariaDB diagram exports SQL again (#640 for #638, Q2 of the landing page plan); what is left for 0.1.0 is the owner's: the first beta (Next up 1), set aside by the owner on 2026-12-12 ("skip this for now, move on next"); the live site's Cloudflare Web Analytics stays on (owner, 2026-12-16), WS-02.2 reworded and ticked again (#739); milestone 0.2.0 (Phase 1b, server mode) started with spike #306: sqlparser-rs reads real MySQL and PostgreSQL dumps, D3's SQL DDL parsing row decided (sqlparser-rs with named workarounds); spike #307 done: D10's WASM build settings and D11's split and 2 MB gzip target confirmed; the Chromium jobs on Ubuntu 24.04 (#549); e2e runs only in CI, in five shards (#428); finished work is in [HISTORY.md](HISTORY.md) |
| **Latest release** | `0.1.0-beta.1` (2026-12-24), a pre-release: Linux and Windows files, the Docker image as `beta`; macOS files follow when GitHub has a Mac |
| **Next release** | a beta at the end of milestone 0.3.0 (the adviser publishes it; owner, 2026-12-24) |
| **Blockers** | none |
| **Live preview** | https://shibbir.me/dbtablesketch/ (`shibbirweb.github.io/dbtablesketch/` redirects there) |
| **Feature acceptance** | 187 / 278 features accepted, 843 / 1092 criteria ticked (Phase 0, Phase 1, Phase 1b and Phase 2 criteria written, Phase 2 in #852, 2026-12-19; #658, 2026-12-12; CR-04 ticked, #713, SV-01 ticked, #720, SV-03 and SV-04 ticked, #729, 2026-12-13; SV-07 but SV-07.6 ticked, #735, 2026-12-14; SV-06 and SV-07.6 ticked, #747, SV-05 and AC-01 ticked, #757, DM-03, DM-05.6 and DM-07 ticked, #773, SV-02 ticked, #765, 2026-12-16; SV-08 ticked, #781, AC-02 ticked, #785, DR-05 ticked, #790, SV-09 ticked, #795, DM-01, DM-08 but DM-08.3, DM-10 and DM-11 ticked, #813, DM-05 and DM-08.3 ticked, #801, WS-07 and WS-05.2 ticked, #821, 2026-12-17; CV-03.3 and CV-25 ticked, #832, RL-13 ticked, #840, 2026-12-18; DB-02 and DB-11 ticked, #864, 2026-12-22) |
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
    - DR-04.2, the first beta: published on 2026-12-24 (#976).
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
    needs no new screen. MariaDB as its own dialect merged (DB-02,
    DB-11; #864) and so did SQLite (DB-10; #873); the DBML parser
    (CM-03 and CM-05 in the core; #880) and Markdown for AI (EX-10; #882);
    Laravel migrations (EX-03; #887) merged; imports into
    a diagram that has tables (IM-13, IM-11, CV-06; #901) and the Rails import (IM-10;
    #920) and SQL Server (DB-15; #913,
    but for its run on a server) merged. Waiting for the owner: the first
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

- Phase 2 building, one task, one worktree and one part session at a time
  (owner, 2026-12-25: "go one by one at a time"). Next, in this order:
  typing in large code further from its limit (#1079), then identity
  columns with switching diagrams (CO-07, NV-08); then 0.3.0 is complete
  and its beta goes out. Milestone 0.4.0 follows in the order of
  `03-feature-scope.md`: `teams-and-levels` and `own-undo` first.
- The repairs before the beta merged and folded (#1078 for #1050, part
  issues #1074 to #1077; plan in `archive/before-the-beta/`, choices in its
  D1 to D11). CM-03.6 now judges the first typing in 2,000 tables: it had
  262 ms and has under 50, but one run of `performance` in two on the last
  commit failed with 56 to 68 ms (#1079): run it again until that is
  mended. For the owner: a look at `/d/online-shop?show=file-changed`
  and `?show=newer-file`, and at Help > Keyboard shortcuts there.
- AdonisJS migrations (#1039 for #139 and #145), the user docs (#1048 for
  #281) and where code mode writes relationships (#1070 for #1064) merged
  and folded, plans in `archive/`. Files have format version 8. For the
  owner: a look at Diagram settings and Split on `/d/online-shop`.
- The docs of 2,000 tables open and take a save without a task over 50 ms
  (#1072): the page cuts the document out of the server's answer as bytes.
- The owner answered every open question up to 1.0.0 (2026-12-24), so
  nothing below waits for them: SQL Server's container is accepted, in CI
  only (DB-15.7, EX-03.4, EX-04.4 can be built); the adviser publishes the
  first beta now, one after each milestone and 1.0.0; size budgets may be
  raised as needed, as little as possible, speed budgets not; three changes
  to the design preview (undo messages above the canvas controls, `int
  unsigned` for the MySQL id key, AdonisJS 7 and 6); new screens are
  designed, shown in the preview and built at once; D8 decided; no extra
  install channels for 1.0.0.
- The first beta, `0.1.0-beta.1`, is published (#976, 2026-12-24): notes,
  files, checksums, attestations and the image checked. Features shipped in
  it with every criterion ticked are Accepted; IM-05 waits for the
  next beta, which ships #461's fix. `gh workflow run release.yml
  -f tag=v0.1.0-beta.1` adds the macOS files once GitHub has Macs. **Before
  1.0.0 macOS must pass.** A test that names version 0.0.0 fails only on a
  release branch: read the version instead.
- Snapshot links merged and folded (#1035 for #120 and #118, part issues
  #1031 to #1034; plan in `archive/snapshot-links/`, choices in its D1 to
  D17). For the owner: a look at `/d/online-shop?show=playground` and
  `/design-preview/shared-view/snapshot`. The next beta ships its fix of
  the client address behind a proxy (SV-04.12).
- Taking a save into the open docs of 2,000 tables held the page for 53 to
  72 ms on slow runners, so DC-01.4 failed there (#1049): a list now draws
  only its changed rows. When the test fails again, its log has the time of
  each step.
- Code mode merged and folded (#1005 for #289 to #300, part issues #995 to
  #1004; plan in `archive/code-mode/`, its Decisions). Files had format version 7 then: an older app opens them
  read-only and an older server refuses them. For the owner: a look at Code
  and Split on `/d/online-shop`. `core.wasm` is nearly full (446,809 of
  450,000).
- The docs view merged and folded (#1023 for #146 to #152, #143 and #46,
  part issues #1016 to #1022; plan in `archive/docs-view/`, its Decisions).
  DC-06.4 reworded: a private diagram's whole Embed entry is disabled. For
  the owner: a look at `/d/online-shop/docs`; the PDF draws Bengali, Arabic
  and Chinese letters as boxes, since they need a font engine.
- A part no longer waits for CI at its end (owner, 2026-12-25): it pushes,
  the next part starts at once and first fixes what the checks found; a
  task's last part and every merge still wait for all of them.
- The criteria of milestone 0.4.0 merged (#1030 for #1024; plan in
  `archive/phase-3-criteria/`): 238 criteria for 35 features, D24 to D27 in
  `04-decisions.md`, and 18 tasks in two lanes in `03-feature-scope.md`. What
  the owner may want to change is listed in that plan's Handoff.
- Sharing merged and folded (#1014 for #161 to #164, #109 and #158, part
  issues #1007 to #1013; plan in `archive/sharing/`, choices in its D1 to
  D23). For the
  owner: a look at `/d/online-shop?show=sharing` and
  `/design-preview/shared-view`. The first load is 164,677 bytes now, with a
  budget of 190,000 (the file's validator loads later); all JavaScript is at
  619,344 of 620,000, so code mode raises that budget. The image of 2,000
  tables still holds the page up for 55 to 74 ms at a time.
- The playground merged and folded (#988 for #114 to #117 and #119, part
  issues #983 to #987; plan in `archive/playground/`, choices in its D1 to
  D9). For the owner:
  D7 (tagged versions stay in the browser when a diagram moves to an
  account) and a look at `/d/online-shop?show=playground`.
- Checks and schemas merged and folded (#994 for #234 and #235, part issues
  #990 to #993; plan in `archive/checks-and-schemas/`, choices in its D1 to
  D13). For the owner: D8 (Add check is in the table's menu, not a button).
- Exports in a module of their own merged and folded (#968 for #964, part
  issues #965 to #967; plan in `archive/export-module/`, choices in its D1
  to D7): four WebAssembly modules, `core.wasm` 363,713 of 400,000 bytes,
  `import.wasm` 729,672 of 820,000, `export.wasm` 238,438 of 250,360. The
  first SQL export of 2,000 tables takes about 80 ms longer than before.
- Links and tools pages merged and folded (#975 for #117, #132 and #229,
  part issues #970 to #974; plan in `archive/links-and-tools/`, choices in
  its D1 to D17). For the owner: a look at
  `/design-preview/tools`. The formatter knows SQL Server's statements
  without a `;` only by some words.
- SQL Server on a server merged and folded (#982 for #856, #137, #138 and
  #461, part issues #978 to #981; plan in `archive/sqlserver-on-a-server/`,
  choices in its D1 to D11): its container runs in CI only, and Laravel
  reaches it through `pdo_dblib`; Microsoft's own driver has a license of
  its own and is not installed.
- Comparing versions merged and folded (#956 for #157 and #160, part
  issues #951 to #955; plan in `archive/compare-versions/`, choices in its
  D1 to D17). For the owner: a look at compare mode on the design preview
  (`/d/online-shop?compare=first-draft`); D10 (tables lose their own colors
  there) and D14 (what the list leaves out) may change.
- The import dialog in three steps merged and folded (#961 for #134, #128
  and #857, part issues #958 to #960; plan in
  `archive/import-dialog-steps/`, choices in its D1 to D4 and on). Prisma 8
  (2026-12-22) has no `migrate diff`: the help's entry needs another look
  once its replacement is documented.
- Version history merged and folded (#950 for #153 to #156 and #97, part
  issues #944 to #949; plan in `archive/version-history/`, choices in its
  D1 to D21): File > Tag a version, the History tab, a read-only page for
  each version, Restore as one undo step. For the owner: a look at the screens on the
  design preview, where Restore on a version's page does not ask yet.
- DBML import merged and folded (#942 for #129, part issues #938 to #941;
  plan in `archive/dbml-import/`, choices in its D1 to D16): DBML is
  pasted, uploaded, dropped or opened as a file, read by `dbml.wasm`, a
  third module fetched only then (175,229 of its 177,955 bytes);
  `schema.rb` opens as a file too. The owner may change D3 (that module's
  budget) and D14 (1 MB in 1,500 ms). Left: a file nothing recognizes is
  refused with "The file is not valid JSON."; `import.wasm` is at 818,317
  of its 820,000 bytes.
- Small fixes merged and folded (#930 for #926, part issues #927 to #929
  and #931; plan in `archive/more-small-fixes/`). Watch CV-25.4 (dropped
  frames at 15% zoom): it failed once there and passed on a re-run.
- Laravel Blueprint merged and folded (#937 for #138, part issues #933 to
  #936; plan in `archive/laravel-blueprint/`, choices in its D1 to D15):
  File > Export downloads a `draft.yaml` that names in comments what a
  draft cannot say. EX-04.4 waits for SQL Server's file. `import.wasm` is
  at 817,108 of its 820,000 bytes: AdonisJS migrations (EX-05) need a
  module of their own or the owner's yes to a new budget.
- SQL Server merged and folded (#913 for #856, part issues #914 to #918;
  plan in `archive/sqlserver-dialect/`, choices in its D1 to D34). **No
  server has run its SQL export**: starting Microsoft's container accepts
  its license terms, which waits for the owner's yes. Then a task of its
  own runs it in the `sql` job (the statements to check are in the
  plan's Handoff) and closes DB-15.7. The owner may change D7 (text goes
  to SQL Server as `nvarchar`), D17 (a computed column without a type is
  `sql_variant`) and D23 (a unique key over a column that may be null is
  a filtered unique index). Laravel migrations for SQL Server (EX-03.4)
  can be built now, but for their run on the same server.
- The Rails import merged and folded (#920 for #130, part issues #921 to
  #924; plan in `archive/rails-import/`, choices in its D1 to D22): a
  `schema.rb` is pasted, uploaded or dropped on an open diagram. The owner
  may change D8 (`string` without a length on PostgreSQL).
- Imports into a diagram that has tables merged and folded (#901 for #133,
  #131 and #6, part issues #902 to #905; plan in
  `archive/import-into-diagram/`, choices in its D1 to D18). The owner may
  change D7 (SQL goes on joining an enum of the same name) and D8.
- The storage of tagged versions merged and folded (#907 for #153, part
  issues #908 to #910; plan in `archive/version-storage/`, choices in its
  D1 to D9). Nothing in the app shows versions yet: the dialogs and the
  History panel (VH-01 to VH-04) go into the design preview first.
- WebAssembly size budgets raised once (owner, 2026-12-23) to 400,000
  for `core.wasm`, 820,000 for `import.wasm` and 1,220,000 for both, from
  362,285, 740,703 and 1,102,988 bytes gzip measured in CI on #901 with
  Laravel merged in.
- For the owner, before code mode calls the parser: the DBML reader adds
  95,870 bytes gzip to `core.wasm` (measured 2026-12-23), which the
  budgets do not cover. Either one more reset (D15) or a module of its
  own that only code mode loads (the adviser's recommendation, if sending
  the diagram between the two is fast enough: measure it first). A text
  of 2,000 tables takes 243 ms in WebAssembly on the busy laptop; CM-03.6
  allows 300 ms, so measure it in CI early.
- Laravel migrations merged and folded (#887 for #137, part issues #888
  to #892 and #899; plan in `archive/laravel-migrations/`, choices in its
  D1 to D27): File > Export downloads a zip that the `sql` job runs and
  rolls back in a Laravel 13 app on every database. EX-03.4 (SQL Server)
  is open. The SQL export no longer writes `enum()` and `SET NULL` where
  MySQL and MariaDB refuse them (#913).
- The DBML parser merged and folded (#880 for #291 and #293, part issues
  #874 to #879 and #886, all on Opus; plan in `archive/dbml-parser/`,
  choices in its D1 to D40): nothing in the app reads DBML yet, but the
  DBML export and copied DBML now hold all DBML can say. The owner may
  change D20 (a sticky note's DBML color is not used), D23, D25 (errors
  held back, notices) and D31 (a named column check goes to the table).
- Markdown for AI merged and folded (#882 for #144, part issues #883 to
  #885; plan in `archive/markdown-for-ai/`, choices in its D1 to D7).
- SQLite as a diagram dialect merged and folded (#873 for #236, part
  issues #868 to #872, all on Opus; plan in `archive/sqlite-dialect/`,
  choices in its D1 to D21): types with their affinity, conversions,
  `.schema` and dumps detected and imported, SQL export run in `sqlite3`
  by the new required check `sql (SQLite 3)`, and SQLite in every dialect
  choice. The owner may change D3 (the preview keeps two databases), D8
  (UUID defaults become 32 hex digits) and D20 (the templates' types).
- Small fixes merged (#895 for #894, part issues #896 to #898; plan in
  `archive/small-fixes/`): a unique index over some rows imports as a
  plain index with a warning (D2, the owner may change it), Add an id
  primary key adds a counting `integer` on SQLite, SE-10.1 (the minimap
  lay over the table it presses) and PG-11.2 no longer flake, and the
  end-to-end tests run in eight jobs of 4 to 6 minutes. For the owner: on
  MySQL that id key is a `uuid`, a type MySQL does not have, on both
  canvases; the adviser recommends the id template's `int unsigned`.
- For the owner: after a click on Undo in the canvas controls, the undo
  message covers Redo and stays while the pointer is on it, on both
  canvases. The message has a Redo button of its own. Moving the message
  would change the design preview, so it stays until the owner says.
- MariaDB as its own dialect merged and folded (#864 for #51 and #237,
  part issues #860 to #863, all on Opus; plan in
  `archive/mariadb-dialect/`, choices in its D1 to D15): its own type
  catalog, conversions, dump detection and SQL writer in both cores, and
  MariaDB in the New diagram dialog, the launchpad, `?driver=mariadb`,
  the status bar and the import dialog. New required check
  `sql (MariaDB 12.3)`. The owner may change D3 (the preview's dialect
  menu keeps two databases), D11 (a dump's JSON columns stay `longtext`
  with their check) and D14 (SQL export writes only the diagram's own
  database).
- The first load is 206,828 of its 210,000 bytes since the editor's own
  messages are in `i18n/editor-messages.ts`: new editor text goes there.
- macOS in CI (owner, 2026-12-22): a pull request merges without
  `rust (macos-latest)` when GitHub had no Mac for it, and the job runs
  on `develop` after the merge, where a missing Mac fails: re-run it
  there. A macOS failure always blocks. The check is not in the ruleset;
  the `passed` gate decides (`scripts/ci/gate.ts`).
- For the owner (not blocking; details in HISTORY.md and the archived
  plans): the first beta (DR-04.2, Next up 1); #513 Dependabot
  security updates after 1.0.0; the adviser's choices each archived plan
  records (for example `landing-page` D3 to D9, `canvas-pixel-parity`
  D7, `low-zoom-drawing` D3). Flakes re-run once: SE-04.1, SE-10.1, an apt 403 while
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
  the e2e job runs as nine shards at once (`e2e (app 1/6)` to
  `e2e (app 6/6)`, `e2e (parity 1/3)` to `e2e (parity 3/3)`, about 5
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
- CI jobs: `changes`, `rust` (Linux, Windows), `rust-macos`, `js`, `docs`, `pr`,
  `version`, `acceptance`, `roadmap`, `e2e (app 1/6)` to `e2e (app 6/6)`
  and `e2e (parity 1/3)` to `e2e (parity 3/3)` (nine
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

- 2026-12-22: The owner resumed work with Phase 2. MariaDB as its own
  dialect planned in four parts (#864 for #51 and #237). Dependabot's
  #859 redone as our own update for #310: `taiki-e/install-action`
  2.91.3 and `actions/upload-pages-artifact` 5.0.1, each pinned to its
  tag's commit.
- 2026-12-22: MariaDB as its own dialect merged (#864 for #51 and #237,
  four parts on Opus): DB-02.1 to DB-02.4 and DB-11.1 to DB-11.4 ticked,
  550 / 843; DB-11.2 names 12.3, the current long-term release; the plan
  archived. A Mac shortage at GitHub held the merge for hours, so a pull
  request no longer waits for one (owner). One worktree at a time, no
  maintenance worktree beside it (owner). Finished bullets and log lines
  up to 2026-12-18 moved to HISTORY.md. DM-10.2's flaky test, then SQLite
  next.
- 2026-12-22: The flaky tests DM-10.2 and RL-09.2 fixed in the tests
  only. RL-09.2 failed because the undo message covered the Redo button
  while the pointer was on it. SQLite next.
- 2026-12-23: SQLite as a diagram dialect merged (#873 for #236, five
  parts on Opus): DB-10.1 to DB-10.8 ticked, 558 / 843; the plan
  archived. The `passed` gate accepts a job no Mac took. Two worktrees at
  once are allowed again for independent tasks (owner): the DBML parser
  (#880) has its lexer, grammar and mapping, its error messages are in
  work.
- 2026-12-23: Markdown for AI (#882 for #144, three parts) and our DBML
  parser (#880 for #291 and #293, seven parts on Opus) merged: EX-10.1 to
  EX-10.5, CM-03.1 to CM-03.4 and CM-05.1 to CM-05.3 ticked, 570 / 843;
  both plans archived. The two ran side by side. SE-10.1 (real) timed out
  twice on `develop` once and passed on the next commit. Laravel
  migrations started (#887); EX-03.2 names `rawColumn` now.
- 2026-12-23: Small fixes merged (#895 for #894, three parts). The
  required checks name the eight end-to-end jobs.
- 2026-12-23: Laravel migrations merged (#887 for #137, six parts):
  EX-03.1 to EX-03.3, EX-03.5 and EX-03.6 ticked, 575 / 843; the plan
  archived. Running the files on real databases found two forms MySQL and
  MariaDB refuse. Imports into a diagram that has tables started (#901).
- 2026-12-23: The owner raised the WebAssembly size budgets (400,000,
  820,000 and 1,220,000), which #901 needs. The storage of tagged
  versions started (#907 for #153), its database part done.
- 2026-12-23: The storage of tagged versions merged (#907 for #153, three
  parts): VH-01.3, VH-01.5 and VH-02.2 ticked, 578 / 843; the plan
  archived. Laravel migrations passed on `develop`, macOS too.
- 2026-12-23: Imports into a diagram that has tables merged (#901 for
  #133, #131 and #6, four parts): 11 criteria ticked, 589 / 843, IM-13.1
  waits for DBML and Rails; the plan archived. SQL Server as a dialect
  started (#913 for #856), its types done.
- 2026-12-23: The Rails `schema.rb` import merged (#920 for #130, four
  parts): 7 criteria ticked, 596 / 843, IM-13.1 waits for DBML; the plan
  archived.
- 2026-12-23: SQL Server as a dialect merged (#913 for #856, five
  parts): 8 criteria ticked, 604 / 843, DB-15.7 waits for a run on a
  server; the plan archived. Small fixes started (#930 for #926).
- 2026-12-23: Small fixes after the imports and SQL Server merged (#930
  for #926, four parts); the plan archived. Laravel Blueprint in work
  (#937 for #138).
- 2026-12-23: The Laravel Blueprint export merged (#937 for #138, four
  parts): 5 criteria ticked, 609 / 843; the plan archived.
- 2026-12-24: The DBML import merged (#942 for #129, four parts): 8
  criteria ticked, 617 / 843; the plan archived. Version history in work
  (#950 for #153).
- 2026-12-24: Version history merged (#950 for #153, six parts): 14 criteria
  ticked, 631 / 843, VH-02.3 and VH-03.1 wait for Compare with current;
  the plan archived.
- 2026-12-24: The TypeScript core's conformance test runs in one worker:
  it had timed out three times at 30 s on slow runners (#942, #957).
- 2026-12-24: The Docker image had 439 bytes left of its budget on the
  comparison branch (#956). The server's binary had no release settings:
  link-time optimization and no symbols make it smaller, so no budget is
  raised.
- 2026-12-24: GitHub had no Mac for days, and `develop`'s gate and every
  release waited for one. Now only `main` and a stable release do (#276),
  so the first beta can go out. The owner answered every open question up
  to 1.0.0 and wants no stop before it.
- 2026-12-24: Prepare release opened #976 for `0.1.0-beta.1`. Two tests
  worked only at version 0.0.0 (the core's version test and the app shell's
  end-to-end test); both are fixed on the release branch, where CI runs at
  the beta's version.
- 2026-12-24: The import dialog in three steps merged (#961, three parts): 14
  criteria ticked, 645 / 843; the plan archived.
- 2026-12-24: Comparing versions merged (#956, five parts): 9 criteria
  ticked, 654 / 843; the plan archived.
- 2026-12-24: Exports in a module of their own merged (#968, three parts), so code
  mode, the formatter and more have room; the plan archived.
- 2026-12-24: `0.1.0-beta.1` published. DR-04.2 ticked, 655 / 843; the features
  it shipped are Accepted (187 of 241) and their issues closed.
- 2026-12-24: The server test of a revision conflict over compare mode
  (VH-05.4) no longer depends on autosave being slower than the page: it
  failed twice on a slow runner.
- 2026-12-24: The acceptance check knows tests whose title is a template
  (`(${side})`, `$command`), and its job runs the website's unit tests too.
  Nothing had been Accepted before, so 71 passing criteria would have been
  refused.
- 2026-12-24: Links and tools pages (#975, five parts) and SQL Server on a server
  (#982, four parts) merged: 18 criteria ticked, 673 / 843; both plans
  archived. `sql (SQL Server 2022)` is a required check, and the end-to-end
  tests of the app run in six jobs.
- 2026-12-24: The playground (#988, five parts) and checks and schemas (#994,
  four parts) merged: 28 criteria ticked, 701 / 843; both plans
  archived. Code mode in work (#1005 for #291).
- 2026-12-24: Sharing (#1014, seven parts) merged: 32 criteria ticked,
  733 / 843; the plan archived. Code mode's core side is done (parts 1 to 5
  of #1005), its editor in work.
- 2026-12-25: Merged code mode (#1005, ten parts) and the docs view (#1023, seven parts):
  75 criteria ticked, 808 / 843; archived.
- 2026-12-25: The criteria of milestone 0.4.0 merged (#1030): 808 / 1081 now.
- 2026-12-25: The owner asked for a comment with the syntax at the top of the
  code and a setting for where relationships are written: CM-13 and CM-14
  added to 0.3.0, nine criteria; and a
  preference for the editor's side in Split: CM-01.5 and CM-01.6, 808 / 1092.
- 2026-12-25: Merged snapshot links (#1035, four parts): 14 criteria ticked,
  822 / 1092; archived. The docs' save in short steps merged (#1049).
- 2026-12-25: The docs of 2,000 tables in shorter steps (#1072 for #146,
  DC-01.4 and DC-01.6): the first rows are drawn at once and the rest in
  steps, and the page cuts the document out of the server's answer as
  bytes instead of reading it and writing it out again.
- 2026-12-25: Merged AdonisJS (#1039), the user docs (#1048) and code-syntax
  (#1070): 19 criteria ticked, 841 / 1092; the three plans archived, the
  roadmap synced.
- 2026-12-26: Merged the repairs before the beta (#1078, four parts): 2
  criteria ticked, 843 / 1092; archived, the roadmap synced. CM-03.6's margin
  is #1079.
- 2026-12-26: `taiki-e/install-action` 2.91.7 in CI, in place of Dependabot's
  #1073.
