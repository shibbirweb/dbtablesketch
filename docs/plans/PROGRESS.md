# Progress tracker

Where DBTableSketch stands, what is done and what is left. The plan is in
[README.md](README.md) and the phases in
[03-feature-scope.md](03-feature-scope.md); this file only tracks status.
Format copied from our SendMock project.

**Last updated:** 2026-12-16

## Current position

| | |
| --- | --- |
| **Stage** | Phase 1, the first beta (planning complete 2026-11-29; Phase 0 done, reviewed against its plan 2026-12-10, #512) |
| **Current phase** | Development resumed 2026-12-05 with the split-plan process (plan folders, a model per part, parts as GitHub sub-issues). Phase 0 merged (W1 to W10); Phase 1 canvas work under way: the real canvas matches the design preview slice by slice (latest: website tests, #501); work runs as small parts on one branch per task, each part a fresh session the adviser starts in an Orca tab (owner, 2026-12-03); the core handoff merged (#459: SQL on real databases, the import and export dialogs and image export on the real editor, crash recovery); saving merged (#480: Save as with This device, Browser or Download, linked folders and files, autosave, open choices, copy into a diagram); Help > About and newer files read-only merged (#489); offline after load and Pages deep links merged (#496: PG-10.1 and PG-10.2, so PG-10 has every criterion ticked); website tests merged (#501: WS-10.1 to WS-10.3, a Lighthouse budget on the landing page); `website live` green again (#505); Phase 0 reviewed against `12-phase-0.md` (#512: 83 promises, the doc's 22 out-of-date points fixed, 3 gaps filed as #513 to #515); D11 and D12 details decided 2026-12-10 (owner); the memory and performance panel merged (#523: PF-02.1 to PF-02.3); tables drawn as rectangles below 15% zoom on large diagrams merged (#529: PF-01.6, and a large diagram keeps its saved view); the acceptance check reads the Playwright, Rust and website test results merged (#536, review gap #514); the dialect criteria merged (#540: DB-04 to DB-08, a `?driver=` link, every built-in type found when typed); schema issues merged (#546: EX-12, the core's twelve issue codes tested, the Issues panel by table); hosted database dumps merged (#556: DB-03, Supabase, Neon, RDS and PlanetScale dumps import with their dialect); performance budgets merged (#557: PF-03, a 1 MB SQL import under 1 s and the bundle size checked in CI); locate and search merged (#570: CV-08, NV-07.1, reworded to the preview), the menu bar and left panel merged (#571: NV-05, NV-01.1, File > New diagram); notes export and tooltips merged (#572: SN-05, NV-06, a shared `InfoTooltip` on both pages), arrange and undo merged (#577: SE-10, SE-04, tests only); the light and dark theme merged (#581: TH-01, the warning and destructive colors the owner approved), keyboard layouts merged (#585: NV-09.2, shortcuts follow the printed character); the release workflows merged (#598: DR-04.1, DR-04.3, DR-04.4; Prepare release, Publish beta, Promote stable, Publish stable, dry runs checked); large diagram rendering merged (#591: PF-01.1, PF-01.2, PF-01.3, PF-01.5; the preview's Table names only card below 25%, the Issues panel windowed, line ends under 500 lines); keyboard and screen readers merged (#604: TH-04.1 to TH-04.5; Tab between tables with a pan, Enter opens the Tables list, F6 between regions, named tables, one live region for every change, axe on every screen and dialog in both themes); canvas pixel parity merged (#614: CV-19.3, CO-12.4, RL-08.2; the open table's Show comment fields and Show link details; CV-19.4 ticked in #625 with D7 taken, the index rows a recorded difference); a steady pan at 2,000 tables merged (#617, #623: PF-01.4 and PF-01.5 pass three runs in a row with no task over 50 ms, no budget raised); the design preview's extra warnings, fixes and link suggestion merged (#630 for #615: EX-12.4, EX-12.5, RL-01.3; three more core warnings, the Issues panel's one-click fixes, "Link to ...?" in the Tables list, a leaner issue badge); the landing page for the first beta merged (#636 for #280: WS-02.1 to WS-02.3; only what works today, no Self-host until the Docker image, the GitHub Pages guide removed from the docs and WS-05.2 unticked, owner 2026-12-12); a MariaDB diagram exports SQL again (#640 for #638, Q2 of the landing page plan); what is left for 0.1.0 is the owner's: the first beta (Next up 1), set aside by the owner on 2026-12-12 ("skip this for now, move on next"); the live site's Cloudflare Web Analytics stays on (owner, 2026-12-16), WS-02.2 reworded and ticked again (#739); milestone 0.2.0 (Phase 1b, server mode) started with spike #306: sqlparser-rs reads real MySQL and PostgreSQL dumps, D3's SQL DDL parsing row decided (sqlparser-rs with named workarounds); spike #307 done: D10's WASM build settings and D11's split and 2 MB gzip target confirmed; the Chromium jobs on Ubuntu 24.04 (#549); e2e runs only in CI, in five shards (#428); finished work is in [HISTORY.md](HISTORY.md) |
| **Latest release** | none |
| **Next release** | `0.1.0-beta.1`, the static mode editor, at the end of Phase 1 |
| **Blockers** | none |
| **Live preview** | https://shibbir.me/dbtablesketch/ (`shibbirweb.github.io/dbtablesketch/` redirects there) |
| **Feature acceptance** | 0 / 175 features accepted, 417 / 537 criteria ticked (Phase 0, Phase 1 and Phase 1b criteria written; #658, 2026-12-12; CR-04 ticked, #713, SV-01 ticked, #720, SV-03 and SV-04 ticked, #729, 2026-12-13; SV-07 but SV-07.6 ticked, #735, 2026-12-14) |
| **Repository** | https://github.com/shibbirweb/dbtablesketch (public; `develop` is the default branch, `main` created from the same first commit `c0ae25f`; both protected by the "Core Protection" ruleset since W10) |
| **Roadmap** | 339 issues (328 features, 11 tasks; PLAN-05 #650 added 2026-12-12) in 7 milestones on the [project board](https://github.com/users/shibbirweb/projects/8), synced by `scripts/roadmap/sync.ts`; board Status follows the acceptance status (#358): 184 Todo, 149 In Progress, 5 Done (PG-11 to PG-16 added as #409 to #414, 2026-12-02; PG-17 to PG-19, DM-12, EX-13 and EX-14 as #415 to #420, 2026-12-03) |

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
    "continue one by one"). 353 / 355 ticked; the two left are the
    owner's or later (WS-02.2 reworded for the host's Cloudflare Web
    Analytics, which the owner keeps on, and ticked again, #739,
    2026-12-16):
    - DR-04.2, the first beta: the owner's step (optional
      `RELEASE_TOKEN` secret, Prepare release with `dry_run`, then
      `bump: minor`, merge the release pull request); then the
      accept-after-beta fold.
    - WS-05.2 (the Install with AI prompt) comes with the Docker image in
      Phase 1b, and with it the landing page's Self-host button and
      Docker quick start tab (owner, 2026-12-12). WS-03.4 belongs to
      1.0.0 (the user docs).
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
    missed once more (1001 and 1125 ms on one slow runner, 2026-12-12,
    passing on re-run; watch only).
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
    the slowest runners, #694 stays open with the owner's options). The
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
    SV-06's task). Paused by the owner after SV-07 (2026-12-14). Next, in
    dependency order (adviser, 2026-12-13), once the owner resumes: SV-06
    server storage (with SV-07.6's test; every new migration in both
    folders), SV-05 instance settings, SV-02 the Docker image (its
    restart and smoke tests need setup, sign-in and saved diagrams), then
    SV-08, SV-09, AC-01, AC-02, the DM features, DR-05 and WS-07. The writer
    should refuse a document that breaks the schema as `writeDiagramFile`
    does. Owner points from #307 (adviser's defaults
    meanwhile): the DBML parser lives where code mode runs (D15); brotli
    through a Cloudflare rule not tried (gzip assumed).
3. #513 (Dependabot security updates) moved to milestone 1.0.0: the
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

- In flight (2026-12-16): SV-06 server storage with autosave
  (`worktrees/server-storage`, branch `feat/server-storage`, draft #747,
  seven parts on Opus, part issues #740 to #746 under #268; SV-07.6 is
  its part 3). The owner resumed work on 2026-12-16 after the pause of
  2026-12-14. WS-02.2 fixed and folded (#739 for #737, one part on
  Sonnet, plan in `archive/website-analytics/`): the owner keeps
  Cloudflare Web Analytics on the live site, so WS-02.2 allows only its
  beacon (exact host and path) and still no cookies; `website live`
  green on `develop` at `2a23813`.
- SV-07 merged and folded (#735
  for #269, part issues #731 to #734, all on Opus; plan in
  `archive/server-postgres/`, choices in its D1 to D6). The server keeps
  its data in SQLite in the data folder, or in PostgreSQL when
  `DBTABLESKETCH_DATABASE_URL` is a `postgres://` URL (connect wait
  `DBTABLESKETCH_DATABASE_CONNECT_SECONDS`, the startup line with the
  password as `***`); `migrations/sqlite/` and `migrations/postgres/`
  with the same versions, each in a transaction, a newer database
  refused; `PostgresDatabase` implements every port (the first user under
  a table lock, D4) behind `AppDatabase`. Server tests open their
  database through `test_database` (`tests/common/test_database.rs`),
  so one list runs on both; tests outside it are listed in
  `SQLITE_ONLY_TESTS` or `TESTS_WITHOUT_A_DATABASE`. New required check
  `server tests (PostgreSQL 15)`: the server tests again against a
  `postgres:15` service; `acceptance` runs
  `scripts/ci/server-tests-on-both-databases.ts`, which fails when a test
  is missing, failed or skipped on one database or a database test never
  opened PostgreSQL. SV-07.6 (50 saves at once on SQLite) is SV-06's
  (D2). Flakes on the branch, re-run once: RL-09.2, PF-01.5 and the
  1 MiB import at 1,180 ms.
- SV-03 and SV-04 merged and folded
  as one task (#729, part issues #722 to #728 under #266, all on Opus;
  plan in `archive/server-accounts/`, choices in its D1 to D20). The
  server build of the app (`PUBLIC_APP_MODE=server`, `build:server`) has
  `/setup` (name, email, password, the setup token when the server asks)
  and `/login` (`next` only for paths on this server). The server: argon2id
  passwords of 12 to 128 characters, `POST /api/setup` (atomic, field
  errors as `invalid_fields`), `dbtablesketch_session` cookies backed by
  the SHA-256 of a 32-byte token, 30 days renewed daily, sign-out and
  sign-out everywhere, `setup_required` and `already_set_up`, the optional
  `DBTABLESKETCH_SETUP_TOKEN`, redirects to `/login?next=`, the
  cross-origin check, the sign-in rate limit with
  `DBTABLESKETCH_TRUST_PROXY`, no secret in logs or bodies, and
  `dbtablesketch reset-password`. New required check `server e2e`:
  Playwright against the real binary, each test on a fresh server. CodeQL
  flags password literals and names like `secret_name` in tests (D8).
  Flakes seen on the branch, re-run each time: the 1 MiB import on the
  slower runner kind (for the owner, as below), an apt 403 from
  `packages.microsoft.com` while installing Playwright's packages, and the
  core's auto layout timing test on macOS (`cargo test` there, so the
  nextest rule that runs it alone does not apply; a small CI follow-up).
- SV-01 merged and folded (#720 for
  #263, part issues #715 to #719, all on Opus; plan in
  `archive/rust-server/`, choices in its D1 to D15). The server crate
  `crates/dbtablesketch-server` builds one `dbtablesketch` binary: settings
  from flags, `DBTABLESKETCH_*` variables, a TOML file and defaults (exit 2
  on a bad one), `{"error":{"code","message"}}` answers, the two security
  headers, one log line per request (text or JSON), the app embedded with
  rust-embed (a build without the app answers pages 503, D8), SQLite in
  the data folder (`data` by default, D2; WAL, one writer, migrations at
  startup; PostgreSQL waits for SV-07, D3), `GET /api/health`, a 303 to
  `/setup` while no user exists (the `users` table, D4), and graceful
  shutdown within 10 seconds. Every server dependency is pinned exactly.
  For the owner (not blocking): the 1 MiB import (PF-03.1, CR-04.9) runs
  about 700 ms on most CI runners and about 1,100 ms on a slower kind,
  so `performance` missed on 3 of the branch's runs and passed on
  re-runs; the budget is the owner's (keep re-running, or widen it).
- CR-04 merged and folded (#713 for
  #253, part issues #705 to #712, all on Opus; plan in
  `archive/rust-core-wasm/`, choices in its D1 to D30). The app runs the
  Rust core as WebAssembly: `core.wasm` in the core worker, `import.wasm`
  in its own import worker that the page starts and loads at idle (on
  import under Save-Data); the page compiles both modules and posts them,
  so offline starts work. A parse that crashes is a failed statement on a
  fresh instance; one with no step for 10 seconds is stopped. The
  TypeScript core stays only as the tests' reference (CR-04.4) and a `js`
  job check proves it is out of the build. Owner's choice in part 7
  (D25): speed fixes in the core, not a larger `opt-level`; the 1 MiB
  import now takes 715 to 866 ms (budget 1,000). Sizes: `core.wasm`
  325,601 and `import.wasm` 672,878 bytes gzip, budgets 360,000, 750,000,
  total 1,100,000; the app's JavaScript 456,313 (was 541,856).
  `acceptance.ts` now reads every ID at the start of a test title (D30).
  #694's owner choice still open (not blocking): rectangles at 15%, wider
  15% budgets, or one more traced part.
- #694's canvas speed task merged and folded (#700, part issues #697, #698, #701 to #703 on Opus, #699
  dropped; plan and findings M1 to M8 in `archive/canvas-speed-margin/`,
  choices in its D1 to D15). Shipped: the blueprint grid on its own
  translated layer and the minimap frame over its shapes (Commit per pan
  down by half or more), CI traces and long frame scripts in the speed
  tests, hidden source maps in `performance-results`. The 2,000-table
  15% lasso and presentation pans still miss on the slowest runners
  (about 17% to 20% dropped, tasks of 51 to 66 ms), so a missed first
  attempt is re-run as before. Owner's choice on #694 (not blocking):
  draw rectangles at 15% (PF-01.6), widen the 15% budgets with M5 to M8
  as the measured reason, or one more traced part.
- CR-03's last task merged and folded
  (#693 for #252, part issues #688 to #692 and #695, all on Opus; plan in
  `archive/rust-core-catalog-layout-types/`, choices in its D1 to D14:
  types re-split into three parts (D10), each generated file proven
  `Exact` and same-shaped in a commit before the swap (D9), the
  envelope's generic messages and the request and event maps stay
  written over generated parts (D11), the core builds its events from
  the generated types (D12)). Rust is now the protocol's source of truth
  (`09-core-interface.md`).
- Export merged and folded (#686 for
  #252, part issues #683 to #685, all on Opus; plan in
  `archive/rust-core-export/`, choices in its D1 to D6: exporters always
  built, outside the `import` feature; `clipboard.copy` JSON sorts layout
  maps by id where TypeScript keeps the document's order (D4, no
  criterion asks for those bytes); import fixtures' diagrams as SQL
  export cases).
- SQL import merged and folded (#681
  for #252, part issues #677 to #680, all on Opus; plan in
  `archive/rust-core-import/`, choices in its D1 to D12: import jobs
  advanced in 20 ms slices by `Core::run_pending_work`, the splitter a
  port of the TypeScript scanner, the reader on sqlparser's tokens, the
  whole payload compared on shared fixtures in
  `packages/core-protocol/fixtures/sql-import/`, a `conformance` cargo
  profile for the harness). The fold moved the `// AC:` markers above
  the import tests, where `scripts/acceptance.ts` reads them.
- The Rust core's session and editing
  merged and folded (#670 for #252, part issues #665 to #669, all on
  Opus; plan in `archive/rust-core-editing/`, choices in its D1 to D15:
  a harness crate over standard input and output, bytes as
  `{ "$bytes": ... }` inside the core and base64 only on the pipe, the
  caller passes the time in, undo records old values as the TypeScript
  recorder does, the full MySQL and PostgreSQL type catalog ported).
  Then validation, viewing and search merged and folded (#675, part
  issues #672 to #674, all on Opus; shared fixtures for both cores in
  `packages/core-protocol/fixtures/`).
- The Rust core's model and file
  format merged and folded (#663 for #252, part issues #660 to #662;
  plan in `archive/rust-core-model/`; adviser's and parts' choices in
  its README D1 to D9: numbers as `f64` written as `JSON.stringify`
  does, a small JSON Schema checker instead of a schema crate, newer
  files pruned to known parts, crate licenses through the JavaScript
  allow list instead of cargo-deny). Part sessions twice stopped on auto mode: a glob path outside
  the worktree (a prompt only a person can answer; the tab was restarted)
  and a deliberate bad dependency (sent the tab another way).
- The Phase 1b criteria merged and folded (#658, #659; part issues #651
  to #657).
  - Adviser's and parts' choices the owner may change, from
    `phase-1b-criteria` (D1 to D41 in its README): own `sessions` table,
    30 days idle (D9); optional setup token (D10); sign-in rate limit
    (D11); passwords 12 to 128 characters (D12); SQLite by default and
    PostgreSQL optional, both in Phase 1b (D16, D6); SMTP and password
    reset by email moved to Phase 3, `dbtablesketch reset-password`
    meanwhile (D17); no limit settings, one 64 MiB body bound (D18);
    public sign-up off on a new instance (D19); a stale save answers 409
    with Reload or Save as a copy (D20); server autosave timed as static
    mode, 20 seconds by default (D22), and autosave off as
    `autosave_seconds: null` in the next `format_version` (D23); no URL
    slug (D24); browser-rendered WebP thumbnails (D30); the dashboard not
    paged (D31); the launchpad is the New diagram flow (D32); five
    release targets, no code signing in Phase 1b (D35, D36); the
    Self-host button with the download page, WS-07.9 (D40).
- Spike #307 done and folded (#649;
  three parts on Opus, part issues #646 to #648; branch
  `spike/wasm-bundle-size` kept, never merged). Spike #306 done and folded (#645;
  branch `spike/sqlparser-coverage` kept, never merged, as
  SPIKE-01); the Phase 1b criteria next (Next up 2). The landing page (#636) and the
  MariaDB SQL export fix (#640) merged and folded; waiting for the owner
  on the first beta.
  - Adviser's choices the owner may change, from `landing-page` (#636):
    D3 (the numbers link to the page's own lists; keyboard shortcuts
    join with their docs page), D4 (the facts in the website, a Bun test
    against the app's registries), D5 (the page names only MySQL,
    MariaDB and PostgreSQL, what import and export handle), D9 (the
    website's preview server sends gzip like the live site, so the
    Lighthouse budget of 90 measures what visitors get; performance 89
    without it, 100 with it).
  - Adviser's choices the owner may change, from `preview-warnings`
    (#630): D2 (#615 and the three warnings as one task), D3 (EX-12.4,
    EX-12.5, RL-01.3 written by the adviser), D4 (the codes and
    `suggested_link`), D5 (the speed diagrams keep their foreign keys
    without indexes; the badge was made cheaper instead), D6 ("Add an
    id primary key" adds `uuid` on every dialect, as the preview), D8
    (the products badge left out of the comparisons, Q4).
  - Adviser's choice the owner may change: D7 of the archived
    `canvas-pixel-parity` taken (2026-12-12, #625): the real index rows
    stay richer than the preview's, a recorded difference CV-19.4 names;
    the comparison stays `test.fixme`.
  - Open for the owner: #513 Dependabot security updates (milestone 1.0.0, turned
    on after that release). The
    adviser's own choices the owner may change: D3 of the archived low
    zoom plan (rectangles: click selects, no moves or menus); D4 and D5
    of the archived `dialect-criteria` (types beyond the preview's list
    found when typed; `?driver=` takes `pgsql`, `postgresql`, `mysql`);
    D4 and D7 of the archived `schema-issues` (EX-12.3 reworded to the
    preview, no count in the export dialog; an optional mismatch badges
    no table, as the preview); D4 and D5 of `locate-and-search` and
    `menu-bar-and-left-panel` (see above).
  - Watch: RL-09.2 (`relationships.spec.ts`, dragging a line moves its
    bend point) failed on several branches on 2026-12-10, passing on
    re-run; macOS runners often not picked up (`rust (macos-latest)`
    cancelled four times on 2026-12-11, each re-run; the owner may drop it
    from the required checks while Rust is small).
- sqlparser-rs spike done (2026-12-12; #306, three parts on Opus, part
  issues #642 to #644; plan and `findings.md` in
  `docs/plans/archive/sqlparser-coverage/`, spike code on
  `spike/sqlparser-coverage`, never merged, D1). 2610 of 2928 statements
  of the 13 fixture dumps parse in 0.64.0; extraction matches the
  TypeScript importer by name on 12 of 13 (all 13 on sqlparser's main);
  1 MiB in 75 ms native; recommendation taken into D3 (`04-decisions.md`).
  For CR-03: own splitter, AST reader, identity pre-pass, the first
  release after 0.64.0 pinned exactly.
- Landing page done (2026-12-12; #636 merged for #280, plan and
  `findings.md` in `docs/plans/archive/landing-page/`, part issues #632
  to #635; WS-02.1 to WS-02.3 ticked, 352 / 355). Sections in the
  `07-site.md` order (hero, how it works, two ways, quick start, works
  with, features, numbers, open source, footer), every list and count
  from `website/lib/landing/product-facts.ts`, checked by Bun tests
  against the app's registries; animations CSS only and off under
  reduced motion; no request to another site. Owner, 2026-12-12: no
  Self-host button until the Docker image (Self-host means the Docker
  image with every feature), the GitHub Pages guide and its Install
  with AI prompt removed from the docs, WS-05.2 unticked (D7, D8).
- Preview warnings done (2026-12-12; #630 merged for #615, plan and
  `findings.md` in `docs/plans/archive/preview-warnings/`, part issues
  #626 to #629; EX-12.4, EX-12.5, RL-01.3 ticked, 350 / 355). The core
  reports `id_column_without_relationship` (with `suggested_link`),
  `foreign_key_without_index` and `one_to_one_not_unique` with the
  preview's messages (`validation/warning-rules.ts`); the Issues panel
  offers the four fixes (`features/issues/issue-fixes.ts`, built only
  for drawn rows); the Tables list suggests the link
  (`tables-panel/link-suggestions.ts`). The issue badge is one span and
  one svg path; the parity comparisons now show the badges on both
  samples and compare the Issues panel. Three performance runs on the
  head passed on their first attempt.
- Steady pan at 2,000 tables done (2026-12-12; #623 merged for #617,
  plan and `findings.md` in `docs/plans/archive/steady-pan-speed/`, part
  issues #619 to #622; no new criteria, PF-01.4 and PF-01.5 were ticked).
  Below 25% the name-only card is the collapsed form of `TableCard` with
  fewer text nodes and no hidden label (D4), the lasso releases its
  selection in one step, Svelte Flow's drag builds on first pointer over
  (`patches/@xyflow%2Fsvelte@2.0.3.patch`), and plain lines are drawn as
  paths on one layer (`plain-lines-layer.svelte`, `data-drawn-lines`,
  D5); a pan step that brings nothing new reuses the same element lists.
  The lasso speed scenario measures the pan after the Pan tool's frame,
  as the plain pan does (D6). Three performance runs on `c312e2c`: every
  scenario on its first attempt, no task over 50 ms, 0.0 to 6.3% dropped
  at 2,000 tables at 15%; `performance-budgets.json` unchanged.
- Canvas pixel parity done (2026-12-11; #614 merged, plan and
  `coverage.md` in `docs/plans/archive/canvas-pixel-parity/`, part issues
  #609 to #613 and #616; CV-19.3, CO-12.4, RL-08.2 ticked, 346 / 352).
  Both preview samples match in every table, group, note and line; new
  comparisons for a selected hand-shaped line, the context submenus (the
  6 shared colors, D5), the canvas toolbar, controls and menus, the open
  table in the Tables list and presentation drawings
  (`design-parity-*.spec.ts`, online shop only, D6). The open table's
  header got Show comment fields and Show link details (CO-12.4 and
  RL-08.2 added, D3; `attached-links.ts`). D4: the link suggestion is
  #615. D7: the index rows' comparison is `test.fixme` for the owner.
  Part 6 (D8 to D10) found why a 2,000 table pan at 15% sometimes has one
  task over 50 ms (the edge row mounted in one frame) and kept the
  attribution in `canvas-speed-pages.ts` (long animation frames on every
  run, `CANVAS_PROFILE=1` traces); three small fixes were worse and
  reverted, so the fix is #617.
- Keyboard and screen readers done (2026-12-11; #604 merged, plan and
  `coverage.md` in `docs/plans/archive/keyboard-and-screen-readers/`, part
  issues #599 to #603; TH-04.1 to TH-04.5 ticked, 343 / 350). F6 and
  Shift+F6 cycle the regions (`features/shell/region-cycle.ts`), Escape
  then Tab leaves the canvas (`focus-outside-region.ts`); Tab walks the
  tables in reading order and pans (`canvas-ui/canvas-tab-order.ts`,
  `canvas/canvas-keyboard.ts`), Enter opens the Tables list (D4),
  Shift+Enter picks several (D7), Space selects a note, Alt+arrows change
  width (D8); a column's menu has Edit link to (D6); real tables are
  buttons named by the card's hidden label (an `aria-label` fails axe
  `label-content-name-mismatch`), handles `aria-hidden`; one `Announcer`
  fed by `CoreSession.apply`, undo and redo; `axe-every-screen.spec.ts`
  in both themes (one Link column dialog fix). WCAG 1.4.11 outlines stay
  with the owner (D9).
- Large diagram rendering done (2026-12-11; #591 merged, plan and
  `coverage.md` in `docs/plans/archive/large-diagram-rendering/`, part
  issues #587 to #590 and #606; PF-01.1, PF-01.2, PF-01.3, PF-01.5 ticked,
  338 / 350). The viewport path and the patched light index had only
  tests missing; below 25% every table is the preview's Table names only
  card (D3) with its line ends and labels (D8) while fewer than 500 lines
  are built (D12, the count in `performance-budgets.json`); below 15% the
  rectangles are drawn at header height (D6); above 80 issues the Issues
  panel draws only the rows in view (D4, D7, `features/shell/virtual-window.ts`
  shared with the Tables list); PF-01.5 covers enums, badges and
  presentation drawings (D5); the speed check also runs on changes to the
  shell and the Issues panel. D8 first cost the 2,000 table budget at 15%
  (57 to 76 ms tasks); part 5 (D10) brought it back (lasso 3.6% dropped,
  no long tasks) without raising a budget. D9 (2 pixels where lines meet
  one header) accepted (D11).
- Release workflows done (2026-12-11; #598 merged, plan and
  `release-design.md` in `docs/plans/archive/release-workflows/`, part
  issues #594 to #597; DR-04.1, DR-04.3, DR-04.4 ticked, 334 / 350).
  `release-prepare.yml` (Prepare release: refuses while CI on `develop`'s
  head is not green, a code scanning alert is open or a release pull
  request is open; `dry_run` default on), `beta-publish.yml`,
  `stable-promote.yml`, `stable-publish.yml` (run after CI on pushes;
  by hand always a dry run, D9), `scripts/release/` with 27 tests and a
  YAML test. Dry runs on `develop`: Prepare release printed
  `0.1.0-beta.1`, `chore:[REL-1] release 0.1.0-beta.1`; the two stable
  workflows printed and published nothing; the first try was refused
  while CI was still running (DR-04.4 seen live). A version of `0.0.0`
  publishes nothing. The first beta is the owner's: an optional
  `RELEASE_TOKEN` (D6), Prepare release for real, merging its pull
  request; then DR-04.2 and the accept-after-beta fold.
- The light and dark theme, and keyboard layouts done (2026-12-11; #581
  and #585 merged, plans in `docs/plans/archive/light-and-dark-theme/`
  and `docs/plans/archive/keyboard-layouts/`; TH-01.1, TH-01.2, NV-09.2
  ticked, 331 / 350). The owner approved light `--warning` `#975406` and
  `--destructive` light `#b91c1c`, dark `#fca5a5` with softer dark button
  tints (theme D4; the preview and website changed with them); TH-01.2
  covers text contrast and meaningful icons and lines, field outlines left
  for TH-04; imported table colors tint headers at 8% (theme D5); a unit
  test checks every palette pair. Shortcuts follow the printed character
  on UK, German and French layouts (`shortcutMatch`, key matches before
  code matches; DE Ctrl/Cmd+Y no longer undoes, FR Ctrl/Cmd+Q no longer
  selects all, the panel toggles with the key printing `\` or `|`); the
  design preview keeps its own key handling (keyboard D4, follow-up).
- Notes export and tooltips, and arrange and undo done (2026-12-11; #572
  and #577 merged, plans in `docs/plans/archive/notes-export-and-tooltips/`
  and `docs/plans/archive/arrange-and-undo/`; SN-05.1, NV-06.1, SE-04.1,
  SE-10.1 ticked, 328 / 350). Notes were already in image exports and
  out of SQL (tests added). The linked file badge and the card's table
  and column comment icons open on click, Enter and Space through one
  shared `InfoTooltip` on both pages (owner chose option A, D4; the card's
  `aria-hidden` moved so Tab reaches the icons, D6); a click pins the
  tooltip so a hover-opened one does not toggle shut. Arrange and undo
  needed no code: unit and e2e tests on both pages. Lesson: a part's
  "CI green" claim was wrong twice; the adviser reads the commit's own
  check runs before merging.
- Locate and search, and the menu bar and left panel done (2026-12-11;
  #570 and #571 merged, plans in `docs/plans/archive/locate-and-search/`
  and `docs/plans/archive/menu-bar-and-left-panel/`; CV-08.1, CV-08.2,
  NV-07.1, NV-05.1, NV-05.2, NV-01.1 ticked, 324 / 350). CV-08 and NV-07.1
  were reworded to the preview (no pulse, substring search; D4, D5 of the
  locate plan); the real open table got the preview's Locate button.
  File > New diagram (Ctrl/Cmd+Alt+N) opens the list with the New diagram
  dialog through `?new` (D4 of the menu plan), Group and Zoom to selection
  are disabled in menus with nothing selected (`isEnabledInMenus`), Select
  all stays on the real page (D5). The rest already worked and now has
  e2e tests on both pages.
- Performance budgets done (2026-12-11; #557 merged, plan in
  `docs/plans/archive/performance-budgets/`, part issues #553 to #555;
  PF-03.1 and PF-03.2 ticked, 318 / 350). A 1 MB SQL import is timed
  through the import dialog against `import.milliseconds` 1000 (826 ms
  on CI: counts 187 ms, apply 639 ms); `scripts/bundle-size.ts` checks
  the built app's JavaScript in the `js` job (gzip first load 188895 B
  against 210000 B, total 523611 B against 580000 B; plan D3: first load
  counts the start page's node); `scripts/performance-budgets.test.ts`
  checks every budget lives in `performance-budgets.json`. GitHub sync
  checked the same day (no drift; SE-07 closed, CV-06 moved to 0.3.0,
  #560).
- Hosted database dumps done (2026-12-11; #556 merged, plan and
  `dump-shapes.md` in `docs/plans/archive/hosted-database-dumps/`, part
  issues #550 to #552; DB-03.1 ticked, 316 / 350). Five fixtures written
  from the providers' documentation (plan D3: no accounts, no real
  dumps) in `import/sql/fixtures/hosted-dumps/` (Supabase, Neon, RDS
  PostgreSQL, PlanetScale, RDS MySQL), each detected and imported in
  `hosted-dumps.test.ts`, and the Supabase and PlanetScale ones through
  the import dialog (`import-hosted-dumps.spec.ts`). `ALTER DEFAULT
  PRIVILEGES` and publications import quietly (D4); a foreign key to a
  table the dump leaves out names its schema, such as `auth.users` (D5).
- Schema issues done (2026-12-11; #546 merged, plan and `coverage.md` in
  `docs/plans/archive/schema-issues/`, part issues #543 to #545; EX-12.1
  to EX-12.3 ticked, 315 / 350). Every one of the twelve issue codes has
  a unit test; issues name their table in `object_ids` (except
  `optional_mismatch`, D7, which would badge a table the preview does
  not), messages follow the preview, `foreign_key_type_mismatch` compares
  catalog names, `missing_reference` covers an enum's schema and a
  table's records. The Issues panel lists issues table by table
  (`order-panel-issues.ts`). EX-12.3 was reworded to the preview (D4):
  the status bar shows the count, the export dialog has none and never
  blocks. The Chromium jobs run on `ubuntu-24.04` (#549, #548 closed),
  since Ubuntu 26.04's image `20261207.23` lacks Playwright's fonts.
- The acceptance check reads every test result (2026-12-11; #536
  merged, plan in `docs/plans/archive/acceptance-test-results/`, part
  issues #532 to #534, closes the review gap #514): the e2e shards, the
  performance job and the Linux `rust` job (cargo-nextest,
  `.config/nextest.toml`) upload JUnit reports that `acceptance` reads; a
  report's file name places it in its suite (`rust-junit.xml`,
  `performance-junit.xml`, `website-junit.xml`); a criterion whose
  tests' suite did not run counts as not run, never failed (D3). The
  website build checks its own e2e results with
  `acceptance.ts --run-results-only` (D4, D6). This bites once a feature
  is marked Accepted.
- Dialect criteria done (2026-12-11; #540 merged, plan and
  `coverage.md` in `docs/plans/archive/dialect-criteria/`, part issues
  #537 to #539; DB-04.1 to DB-08.1 ticked, 312 / 350). The type catalog
  holds every built-in PostgreSQL and MySQL type; those beyond the
  preview's list are search only (`is_listed: false`, plan D4), so the
  unfiltered picker stays the preview's. `/app/?driver=pgsql` or
  `driver=mysql` starts a new diagram (D5; an unknown value gives MySQL
  with a notice; the link wins over reopening the last diagram). The
  importer keeps an alias as written (`int[]` is shown as `integer[]` in
  the picker). `core-worker.test.ts` (CR-02.1, CR-05.2) timed out locally
  for a part session; CI passes it. Dependabot's #491 was redone as #542
  (setup-node 7.2.0).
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

- 2026-12-12: A steady pan at 2,000 tables merged (#623 for #617, four
  parts on Opus; no new criteria, 346 / 352); the plan archived. Three
  performance runs on the head passed with no task over 50 ms and no
  budget raised. #513 moved to 1.0.0 (owner). The 2026-12-09 bullet and
  log lines moved to HISTORY.md. CV-19.4 (D7) next.
- 2026-12-12: CV-19.4 ticked (#625, 347 / 352): every state it lists has
  a passing comparison; D7 of the archived `canvas-pixel-parity` taken
  with its recommended option (the index rows a recorded difference, the
  owner may change it). #615 next.
- 2026-12-12: Preview warnings merged (#630 for #615, four parts on Opus;
  EX-12.4, EX-12.5, RL-01.3 ticked, 350 / 355); the plan archived. Every
  criterion the adviser can build for 0.1.0 is done; WS-02 and the first
  beta wait for the owner.
- 2026-12-12: Landing page merged (#636 for #280, four parts on Opus;
  WS-02.1 to WS-02.3 ticked, WS-05.2 unticked with the GitHub Pages guide
  removed, 352 / 355); the plan archived. The MariaDB SQL export fix next.
- 2026-12-12: A MariaDB diagram exports SQL merged (#640 for #638, one
  part on Sonnet; EX-01.1 test added); the plan archived. `website live`
  fails on `develop`: the live site loads Cloudflare Web Analytics, for
  the owner (Next up 1).
- 2026-12-12: The owner set the 0.1.0 owner steps aside ("skip this for
  now, move on next"); milestone 0.2.0 started. Spike #306 done (three
  parts on Opus, #642 to #644): sqlparser-rs with named workarounds,
  taken into D3; the plan archived, the spike branch kept unmerged.
  Spike #307 (WASM sizes) next.
- 2026-12-12: Spike #307 done (three parts on Opus, #646 to #648):
  `import.wasm` 530 KB and `core.wasm` an estimated 230 to 690 KB gzip,
  no `wasm-opt`, the split kept; taken into D10 and D11, the plan
  archived, the spike branch kept unmerged. The Phase 1b criteria next.
- 2026-12-12: The Phase 1b criteria merged (#658 for PLAN-05 #650, seven
  parts, six on Opus and one on Sonnet): 182 criteria for the 20 Phase 1b
  features, D3's server crates and D6 decided, 352 / 537; the roadmap
  synced (22 issue bodies), the plan archived. CR-03 next.
- 2026-12-12: The Rust core's model and file format merged (#663 for
  #252, three parts: two on Opus, one on Sonnet): CR-03.1, CR-03.2 and
  CR-03.11 ticked, 355 / 537; the plan archived. CR-03's operations task
  next.
- 2026-12-12: The Rust core's session and editing merged (#670 for #252,
  five parts on Opus): every operation with undo and redo, the native
  conformance harness in CI (84 of 116 checks pass, none fail); no
  criterion ticked (CR-03.3 waits for no skipped check); the plan
  archived. CR-03's viewing, search and validation task next.
- 2026-12-12: The Rust core validates, renders and searches (#675 for
  #252, three parts on Opus): CR-03.4 and CR-03.9 ticked, 357 / 537; 101
  of 116 conformance checks pass natively; the plan archived. CR-03's SQL
  import task next.
- 2026-12-13: The Rust core imports SQL and diagram files (#681 for
  #252, four parts on Opus): CR-03.5, CR-03.6 and CR-03.12 ticked,
  360 / 537; 107 of 116 conformance checks pass natively; D3 reworded
  (a reader over sqlparser's tokens); the plan archived. CR-03's exports
  and `clipboard.copy` task next.
- 2026-12-13: The Rust core exports SQL, JSON and DBML and copies to the
  clipboard (#686 for #252, three parts on Opus): CR-03.7 and CR-03.8
  ticked, 362 / 537; 114 of 116 conformance checks pass natively (the
  other 2 need `catalog.get` and `layout.auto`); the plan archived.
  CR-03's last task (catalog, auto layout, `ts-rs`) next.
- 2026-12-13: The Rust core's catalog, auto layout and generated protocol
  types (#693 for #252, six parts on Opus): CR-03.3, CR-03.10 and
  CR-03.13 ticked, 365 / 537, so CR-03 has every criterion ticked; 116 of
  116 conformance checks pass natively; the plan archived. #694 (the
  PF-01.5 margin) next, then CR-04.
- 2026-12-13: #694's canvas speed task merged (#700, part issues #697,
  #698, #701 to #703 on Opus, #699 dropped; plan in
  `archive/canvas-speed-margin/`, findings M1 to M8, choices in its D1 to
  D15). The blueprint grid moves on its own layer and the minimap frame
  sits over its shapes, so a pan no longer repaints the canvas for them
  (Commit per pan down by half or more); the speed tests keep CI traces
  and long frame scripts. Tried and dropped with numbers: a viewport
  layer hint, smaller batches, Svelte Flow's culling off or stepped,
  nodes placed with `left` and `top`. The 2,000-table 15% pans still miss
  on the slowest runners; #694 stays open with the owner's options
  (rectangles at 15%, wider 15% budgets, one more traced part). Next:
  CR-04.
- 2026-12-13: The core as WebAssembly merged (#713 for #253, eight parts
  on Opus): CR-04.1 to CR-04.12 ticked, 377 / 537, CR-04.2 reworded to
  the page's `compileStreaming` (D22) and D10 with it. The app runs only
  the Rust core; the speed fixes the owner chose (D25 to D27) put the
  1 MiB import at 715 ms; WASM size budgets in `performance-budgets.json`.
  The plan archived; the 2026-12-10 bullets moved to HISTORY.md. SV-01
  next.
- 2026-12-13: The Rust server merged (#720 for #263, five parts on
  Opus): SV-01.1 to SV-01.12 ticked, 389 / 537. One binary serves the
  embedded app and its API with settings, errors, headers, logs, the
  SQLite app database, health, the first-run redirect and graceful
  shutdown. The plan archived. Phase 1b order set by dependency
  (Next up 2); SV-03 next.
- 2026-12-13: First-run setup, accounts and sessions merged (#729 for
  #265 and #266, seven parts on Opus): SV-03.1 to SV-03.6 and SV-04.1 to
  SV-04.15 ticked, 410 / 537; the `server e2e` job added and required.
  The plan archived. SV-07 next.
- 2026-12-14: SQLite by default, PostgreSQL optional merged (#735 for
  #269, four parts on Opus): SV-07.1 to SV-07.5, SV-07.7 and SV-07.8
  ticked, 417 / 537; SV-07.6 moves to SV-06's task. The `server tests
  (PostgreSQL 15)` job added and required. The plan archived. Paused by
  the owner; SV-06 next when the owner resumes.
- 2026-12-16: The owner resumed work and keeps Cloudflare Web Analytics
  on. WS-02.2 reworded and its test allows only the beacon (#739 for
  #737, one part on Sonnet); `website live` green, WS-02.2 ticked again,
  417 / 537; the plan archived. SV-06 planned in seven parts (#747).
