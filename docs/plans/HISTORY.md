# Progress history

Finished work moved out of [PROGRESS.md](PROGRESS.md) so that file stays
short. The adviser moves a feature's Resume here bullet here when it folds
the next one, and log lines older than the last two days. Finished work
is newest first, the update log oldest first, as in PROGRESS.md.

## Current phase (as of 2026-12-03)

Phase 0: W1 to W10 merged; the website, its wordmark, the phone performance fix and the app design preview are live (#325 to #328); storage PR 3 (#355) and core import and export (#359) and the real dump fixtures (#361) merged; the real canvas on Svelte Flow with tables (#364) columns (#369) and relationships and indexes (#380) merged, Close merged (#382); the design preview grew by 35 features (#386), all in Phase 1 for the real canvas, pixel perfect (owner); canvas parity and speed merged (#402: the pixel comparison against the preview and the speed check in CI); selection and editing merged (#404: the real canvas built from the preview's own components in `features/canvas-ui/`, file format version 2); the lasso speed fix merged (#406: a lasso over 2,000 tables within the long-task budget again); groups and notes merged (#421: groups and notes edited on the real canvas from the preview's components, a virtualized Tables list); develop's required speed check is red after #421 (PF-01.5 panning groups and notes after a lasso), fixed in small parts by `docs/plans/tasks/groups-pan-speed.md` in `worktrees/groups-pan-speed`; work now runs as small parts, one headless session and one pull request each, started by the adviser (owner, 2026-12-03; AGENTS.md, Small parts, one session each); saving planned (Next up 6, owner 2026-12-02 and 2026-12-03); every Phase 0 criterion ticked (DR-01.4, #367); the main folder is the adviser with one feature worktree and at most one maintenance worktree (owner, 2026-11-30)

## Finished work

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
- The `pr` check accepts Dependabot (2026-12-10; #531 merged, plan in
  `docs/plans/archive/pr-check-dependabot/`, part #530, closes the
  review gap #515): the title is checked with the pull request's author,
  and only Dependabot's own `Signed-off-by: dependabot[bot]` line is
  dropped from its commits before the trailer rules. #491 could still not merge (CodeQL skips
  Dependabot branches) and was redone as #542.
- Low zoom drawing done (2026-12-10; #529 merged, plan and
  `measurements.md` in `docs/plans/archive/low-zoom-drawing/`, part issues
  #525 to #528; PF-01.6 ticked, 305 / 350). Measured on the real canvas
  first: 5,000 tables missed the 50 ms task budget from 15% down (61 to
  107 ms tasks), so below 15% with 500 or more tables in view the canvas
  draws tables as colored rectangles with hairlines on one `<canvas>`
  (`table-rectangles-layer.svelte`) and Svelte Flow holds no table nodes:
  5,000 tables at 10% now 0 long tasks, 0% dropped. Click selects,
  double-click zooms to the table, drag pans; no lasso, moves or menus
  there (plan D3, the adviser's choice). Found and fixed on the way: a
  large diagram opened at 100% and lost its saved view (D6). The switch
  has no hysteresis (a pan across 500 tables in view switches each time).
  CV-16.1 and CV-16.2 now open their 1,000 tables at 15%. The design
  preview never switches. Part 4 started on Sonnet and was finished on
  Opus (D7) after a click bug in part 3's code (D8). The fold also set
  24 Phase 1 features whose criteria were ticked but whose status still
  said Not started (CV-04, CV-20, NV-03, PG-11 and others) to In
  progress, so the board shows them (folds now set the status too).
- Memory and performance panel done (2026-12-10; #523 merged, plan in
  `docs/plans/archive/memory-panel/`, part issues #519 to #522; PF-02.1 to
  PF-02.3 ticked, 304 / 350). View > Memory and performance (a checked
  item, remembered with the layout, plan D3) puts a summary in the real
  editor's status bar that opens a popover with every D12 metric; the
  design preview has none. Core memory is `stats.wasm_memory_bytes` once
  the Rust core reports it, until then the TypeScript core's worker heap
  (`core_heap_bytes`, plan D4; whether CI's Chromium gives it in a
  worker is not recorded yet, verify). Past 80% of the JS heap limit, the
  storage quota or 4 GB of WASM memory the summary turns amber and one
  toast per page offers Save to file or Names only. Parts 1 and 2 on Opus,
  3 and 4 on Sonnet; every part passed its first check (RL-09.2 flaked
  once on part 4's first push).
- D11 and D12 decided (2026-12-10, owner, `04-decisions.md`): the memory
  panel is a status bar summary with a popover, warning with an amber
  summary and one toast per session (PF-02.1 and PF-02.3 reworded); below
  about 12% zoom, many tables are drawn on one `<canvas>` (PF-01.6 added,
  350 criteria). AGENTS.md says Phase 1 (#517).
- Phase 0 review done (2026-12-10; #512 merged, plan and `findings.md` in
  `docs/plans/archive/phase-0-review/`, issue #507, part issues #508 to
  #511): 83 promises of `12-phase-0.md` checked against the repository
  and GitHub's live settings: 58 hold, 21 drifted and 1 was superseded
  (all edited in `12-phase-0.md`, whose Status now says done), 3 gaps
  filed (#513 to #515, Next up 2). No code or setting changed and no
  feature was marked Accepted (Definition of Done item 9 needs a beta).
  AGENTS.md's Current phase section now says Phase 1 (#517). The `performance` job on `develop` failed once on
  `d8252ae` (PF-01.4 panning at 2,000 tables, a long-task budget; re-run).
  Parts 1 to 3 ran on Opus, part 4 on Sonnet; every part passed its
  first check (part 1's session stopped once on a lost API connection
  and finished after a message in the same tab).
- Website tests done (2026-12-10; #501 merged, plan in
  `docs/plans/archive/website-tests/`, part issues #498 to #500; WS-10.1
  to WS-10.3 ticked, 301 / 349). The link crawler starts from every docs
  page, `/changelog/`, `/llms.txt` and `/llms-full.txt`; a Playwright test
  runs Lighthouse (the `lighthouse` package, not Lighthouse CI) three times
  on the landing page with default mobile settings in its own project
  after the other site tests: performance 92, the rest 100 (2 points of
  margin on performance; the live site scores 100 in all four). User
  docs stay as they are until 1.0.0 (WS-03.4). #288 reopened after the
  pull request's "Closes" closed it (features stay open until accepted).
- Website live fixed (2026-12-10; #505 merged, plan in
  `docs/plans/archive/website-live-fix/`, issue #503, part #504):
  `website live` was red on every push to `develop` from #480 to #502,
  unseen because it runs only on `develop`. The deploy reports
  `http://shibbir.me/dbtablesketch/`, the site redirects to `https`, and
  the tests' stored first-visit answer belonged to the `http` origin;
  the job now tests the address the redirects end at. The PG-10.1 script
  check counts only the site's own scripts, since the custom domain's
  Cloudflare injects its Web Analytics beacon (keeping it is the owner's
  choice). Run 48465322118 on `706a0cf`: every live test passed, Lighthouse
  100 in all four. The adviser now checks the `develop` run after each
  merge.
- Static mode on Pages done (2026-12-09; #489 and #496 merged, plans in
  `docs/plans/archive/static-mode-on-pages/` and
  `docs/plans/archive/offline-and-deep-links/`; PG-09.4 and PG-10.1 to
  PG-10.3 ticked, 298 / 349). Saving's later items stay for Phase 4b
  (before 1.0.0): PG-18 install and offline after a reload, PG-19 merge
  changes made elsewhere, DM-12 lock, EX-13 editable images, EX-14 the
  HTML file; cloud storage (D19: PG-12 to PG-16) comes after the stable
  release (Phase 5), once the owner has registered the app with each
  provider and added a privacy policy page. Left open: reloading a newer
  file's tab finds no saved diagram, since a read-only file is never
  written to browser storage; the error page's code (`nodes/1`) is not
  prefetched, so an error shown offline after load may not draw. Still
  open from saving (#480): a real Chromium may block the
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

- Static mode on Pages (2026-12-09, #489 and #496 merged, plans in
  `docs/plans/archive/static-mode-on-pages/` and
  `docs/plans/archive/offline-and-deep-links/`; feature issues #248 PG-09
  and #249 PG-10, part issues #484, #485 and #493 to #495; #486 to #488
  closed as moved): Help > About on both editors from one shared
  component (PG-10.3, Sonnet); a file from a newer `format_version` opens
  read-only with a banner (PG-09.4); after start the app prefetches both
  routes' code, the preview editor and the core worker's script, kept as
  a Blob URL (PG-10.2, D5 of the offline plan); offline tour and
  same-origin e2e tests (10 tests naming PG-10.2) and Pages deploy and
  deep link tests (`website/tests/e2e/pages-app-deploy.spec.ts`,
  PG-10.1, Sonnet). The owner chose to merge #489 after its part 2 and
  continue in a new plan. Every part passed its first check.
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
- Core handoff (2026-12-06, #459 merged, plan in
  `docs/plans/archive/core-handoff/`; feature issues #121, #123, #135,
  #136, #141, #248, #251, #254, part issues #449 to #458, #460 and #462 to
  #466): 16 parts (1b, 4b, 7b and 8b to 8d added under way), parts 2 and
  7 on Sonnet. SQL export runs on MySQL 8.4 and PostgreSQL 15 and 19 in
  CI (`sql (...)` jobs, now required; file format version 5 keeps index
  prefix lengths), the export dialog's SQL options in the core (D16),
  conformance coverage, SQL files open as diagrams, the import dialog
  (preview first, approved by the owner, D13) and the export dialog on
  the real editor, a file dropped on an open diagram goes to the import
  dialog on both pages (D15), image export on the real editor (our own
  SVG renderer from `render.get`, WebP, PNG, JPG and SVG, system fonts
  in SVG, D14, D17), checked pixel for pixel against the canvas with an
  accepted antialiasing difference at corners, line ends and bends
  (owner, D18), crash recovery of the core's worker (CR-02.4) and a 1 MB
  import with no main-thread task over 50 ms. 23 criteria ticked
  (277 / 349). Left open: issue #461 (quoted type names lower-cased on
  import); a primary key written from an index loses its prefix lengths
  on export (`write-sql.ts`, no fixture needs it); a crash before the
  first diagram opens shows "could not be opened again" and leaves an
  unhandled rejection; `import.apply`'s reply is about as large as the
  `changed` event (a smaller one would save a structured clone); the
  export dialog's drop option says "Start each table with DROP TABLE IF
  EXISTS" though the core writes all drops in one block (the preview's
  wording).

- Presentation and the command palette (2026-12-06, #445 merged, plan in
  `docs/plans/archive/presentation-and-palette/`; issues #388, #96, parts
  #437 to #446): the first task on the split-plan process. 9 parts (7 split
  into 7 and 7b, D3), parts 1 and 6 on Sonnet, the rest on Opus, each
  part file with a Code section written just before it; every part passed
  its first check and fixed its own CI failures, with no fix sessions.
  Built from the preview's own components (`canvas-ui/presentation/`,
  `canvas-ui/command-palette.svelte`): Present and Stop, read-only
  presenting, pen, highlighter, arrow, box, eraser, laser, text, the bar's
  tooltips and full screen; Ctrl/Cmd+K with the preview's view actions,
  tables and `table.column` search (the core's new `qualified` search rule
  with column types and its conformance check). Owner: after Enter on a
  column the cursor stays in its name on both pages (D5, the shared palette
  changed). 10 criteria ticked (254 / 349).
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
- Lines and layout (2026-12-04, #429 merged, worktree closed; issues
  #396, #66, #232, #5, #394, #89, #258): 11 parts on one branch, the
  first task with a draft pull request and e2e only in CI. Built on the
  real canvas from the preview's code, moved to `features/canvas-ui/`
  (`line-label`, `line-hover`, `route-geometry.ts`, `manual-route.ts`,
  `route-handles.svelte`, `auto-layout.ts`, the reset dialog): line
  labels (RL-10.3), hovering a line (RL-04.3), lines shaped by hand
  (RL-12: handles, drags, following their tables, Reset line, Tidy
  line), file format version 4 (`route` on a relationship's layout
  entry, exclusive with `bend`, core `layout.route`), Reset all
  positions through the core's `layout.auto` (CV-05, locked tables stay,
  one undo step), fit to view as in the preview (45% floor, 40 px across
  and 64 px down), PF-03.1's auto layout budget (`autoLayout`, 200 tables
  under 500 ms) and PF-01.5 with hand-shaped lines. Reworded to the
  preview: RL-12.5, CV-05.1 (no View menu item or Ctrl/Cmd+Shift+L),
  CV-05.2 (a table may land on a locked one), CV-17.1. 15 criteria
  ticked (235 / 349). Not ticked: PF-03.1 (import time and bundle size
  not measured), PF-01.5 (enum and attribute badges and presentation
  drawings), CV-04.3 (image export), SE-10.1 (only its lock part).
- Tables and view (2026-12-04, #426 merged, worktree closed; issues #393,
  #394, #389 to #392, #4, #2, #100, #28, #73, #80): 15 parts plus 7b and
  two check fixes on one branch. Built on the real canvas from the
  preview's components: collapse (TB-13), locked tables (TB-14, file
  format version 3 with `locked` on every layout table, core
  `layout.lock`, copies unlocked), focus mode (CV-21), column display
  (CV-22, lines to a hidden column meet the first row), issue badges
  (CV-23), search dimming and one open table in the Tables list (the core
  search gains a contains match), the dots grid on both pages (CV-02.3,
  preview change approved), the minimap (`canvas-minimap.svelte`, Alt+M,
  `ViewportState.jumpTo`, `keys_h` in light index entries), first-run tips
  (CV-24), the tests #421 left for groups and notes, and edge scrolling as
  in the preview (new CV-01.4: 14 px a frame within 40 px of the edge for
  every drag, Svelte Flow's auto-pan off, dragged objects stay drawn far
  from their saved place). Reworded to the preview: CV-22.1, CV-23.1,
  NV-07.2. The parity spec starts Chromium with `--disable-lcd-text` and
  `--disable-prefer-compositing-to-lcd-text` (grayscale text, the same
  layers as with LCD text; on x86 Linux the first flag alone moved one
  pixel of a group corner on the preview). 19 criteria ticked
  (221 / 349). Not ticked: TB-14.1 (Reset all positions, Next up 1),
  CV-04.3 (image export, EX-07), SE-05.1, SE-05.4 and SE-10.1 (only their
  collapse, lock and focus parts are tested). Left open: lines to a
  dragged table are not drawn while it is far from its saved place (they
  return on drop); on touch, a dragged table or note catches up with the
  finger only on its next move while the view scrolls; three behavior
  tests (SE-05.4, SE-10.1 and SE-05.1, real page) failed about half the
  time in a slow local arm64 container, never on CI. Questions for the
  owner: on the preview, Escape right after writing in a new note shows
  "Empty note, double-click to write" although the text is saved (fix the
  preview?); on both canvases, Escape within a frame of a menu opening
  clears the selection (fix both?); the preview badges 6 sample tables
  with issues, the real canvas none until the validation rules are built.
  Issue #256 (PF-01) was found closed (2026-12-03) although PF-01 is
  not done; reopened.
- Groups pan speed (2026-12-04, #424 merged, worktree closed; issue
  #256): the first task done in small parts (part 1 headless, parts 2, 2b
  and 3 in Orca tabs; context 233k, 122k and 77k; part 1 cost $3.58).
  Cause: each group region's dashed, rounded border was drawn again on
  every pan frame, as tables mounted under it, and CI draws on the CPU;
  the grid's half-pixel offset made it slower too. Fix: the grid starts on
  a whole pixel (`canvas-geometry.ts`, unit tests named PF-01.5), and the
  group border is four straight dashed sides between rounded corners,
  drawn as fills (owner, 2026-12-04, option B, so the design preview
  changed the same way; the pixel checks still match). CI: PF-01.5 0.0%
  dropped at every zoom except 2,000 tables at 15% (1.4%), no long task;
  PF-01.4 0.0%. Left: with a local 4x CPU slowdown, PF-01.4 and PF-01.5 at
  2,000 tables and 15% still have a few 52 to 67 ms tasks from mounting
  tables, lines, groups and notes as they scroll in (not a CI failure).
  Nothing ticked (PF-01.5 still waits for hand-shaped lines and
  presentation drawings).
- Canvas groups and notes (2026-12-03, #421 merged, worktree closed;
  issues #72 to #84, #397, #398, #26, #28, #42, #95, #13, #256, the SE
  issues): groups and notes are edited on the real canvas from the
  preview's own components, now in `features/canvas-ui/`
  (`group-region.svelte`, `sticky-note.svelte`, `note-styles.ts`,
  `group-colors.ts`, `group-settings.svelte`); `NoteAndGroupActions`
  (`useNoteAndGroupActions`) adds, edits, moves and deletes them; the core
  gained `group.move` (group order) and `column_count` on index entries.
  The owner (2026-12-02): the canvas follows the preview, so a group's area
  always hugs its tables (no stored size, a group with no tables is not
  drawn), membership changes only through Create group, Move to group and
  the Group fields (never by dragging), groups never collapse on the
  canvas (only their folders in the Tables list), notes never join a
  group; criteria reworded to that, TB-08.1 and GR-08.1 dropped (issues
  #26 and #79 synced), Delete on a focused group header does nothing and
  Cut on a group copies its tables and deletes the group (owner,
  2026-12-03). The Tables list was rebuilt as the preview's (folders by
  group, grip and Alt+arrows to reorder, target button, closed rows) and
  virtualized (`table-list-rows.ts`: the rows in view plus 8 each side;
  PF-01.3's search results and issue list are still not virtualized). A
  hidden Tables list keeps its last heights (it grew without limit while
  hidden, an 80 to 104 ms task at 2,000 tables). Speed with groups and
  notes in PF-01.5: no long task at 500 and 2,000 tables, lasso release
  within one frame; at 4x CPU slowdown, 15%, the lasso frame went from 50
  to 33 ms and dropped frames from 13.8% to 7.4%. Parity (CV-19.4) gained
  the group and note states; checked in Playwright's Linux image. Ticked
  (25): GR-01.1, GR-01.2, GR-03.1, GR-05.2, GR-06.1, GR-07.1, GR-09.2,
  GR-09.3, GR-09.4, GR-10.1, SN-04.1, CV-13.1, CV-13.2, TB-10.2, NV-02.1
  to NV-02.3, CO-12.3, SE-01.1, SE-03.1, SE-04.2, SE-06.2, SE-08.2,
  SE-09.1, SE-11.1. Partial (a part untested, Next up 1): GR-02.1,
  GR-03.2, GR-04.1, GR-05.1, GR-09.1, SN-01.1, SN-02.1, SN-03.1; later
  slices: SN-05.1 (image and SVG export), SE-04.1 (import, IM-01),
  SE-05.1 and SE-05.4 (lock, Tidy line, focus), PF-01.3, PF-01.5, CV-19.4.
  The real canvas culls what lies under the right panel; the preview keeps
  everything in its DOM, so behavior tests check objects in view.
- Resume (2026-11-30, adviser): the main folder is the adviser again,
  with one worktree at a time per task (owner; AGENTS.md, Adviser and one
  worktree at a time). Storage PR 3 merged (#355, PG-08.3, PG-08.4,
  PG-08.6, DM-04.1 and DB-01.1 ticked), core import and export merged
  (#359, 13 criteria ticked), the roadmap sync merged (#358, DR-07.4
  added and ticked in #360), the real dump fixtures merged (#361,
  IM-05.5 ticked), GR-05.2 added (#362), SPIKE-01 done (#363, issue #305
  closed), the real canvas with tables merged (#364, 40 criteria ticked).
  Criteria: 97 / 264. The roadmap sync after #365 moved the 24 started
  CV and TB features to In Progress. The merge settings maintenance
  worktree merged (#367, DR-01.4 ticked, 98 / 264). Columns merged
  (#369, 33 criteria ticked: 30 CO plus CV-16.2, TB-06.2 and TB-07.2):
  131 / 264. The roadmap sync after #370 moved the 17 CO features to In
  Progress. The design preview flag merged (#378). Relationships and
  indexes merged (#380, 24 criteria ticked, with CO-13.3 and TH-01.3):
  155 / 271. CV-19 and TB-04.3 added (#383, 155 / 276). Close merged
  (#382, PG-08.7 ticked, 156 / 276). The design preview grew by 35
  features (#386); folded into 60 new Phase 1 criteria and 17 more
  features (156 / 336, 151 features). Canvas parity and speed merged (#402;
  CV-07.1 and RL-08.1 reworded to the preview and ticked again, with
  CV-19.1, CV-19.2, TB-04.3 and PF-01.4: 160 / 336). Selection and
  editing merged (#404; SE-07.1, SE-08.1, TB-11.2 and CV-11.2 dropped,
  TB-01.3 and NV-02.4 added, 25 criteria ticked: 178 / 334). No worktree
  is running; the next one is groups and notes (Next up 1). The lasso
  speed fix merged (#406, nothing ticked: PF-01.5 still needs the later
  slices' features, PF-03.2 the WASM budgets of Phase 1b). Groups and
  notes merged (#421, 25 criteria ticked: 202 / 348; TB-08.1 and GR-08.1
  dropped, TB-10.1 reworded and unticked); no worktree is running; the
  next one is tables and view (Next up 1).
  Linked files planned (owner, 2026-12-02; Next up 6): PG-08.8 and PG-09.5
  to PG-09.8 added; cloud storage planned for after the stable release
  (Phase 5, D19, PG-12 to PG-16, owner). Saving before stable (owner,
  2026-12-03, D20): PG-08.9, PG-09.9, PG-09.10, PG-11 and PG-17 in Phase
  1 (Next up 6); PG-18, PG-19, DM-12, EX-13 and EX-14 in Phase 4b
  (178 / 350). User docs are written for the first stable release; until
  then feature work leaves `docs/wiki/` as it is (the groups and notes
  session was told). An app update never clears browser
  storage; clearing site data, the browser freeing disk space and
  Safari's 7-day rule can, so Save also writes the linked file.
- Lasso speed (2026-12-02, #406 merged, worktree closed; issue #256):
  after #404, PF-01.5 (a lasso, then a pan of 2,000 tables at 15%) failed
  on `develop` in four of five runs (one task of 53 to 69 ms; budget 50).
  The cause was the lasso's release: a full canvas build, all 2,000
  Tables list items reading the whole selection, every drawn table's lasso
  highlight, every drawn line reading Svelte Flow's whole node list
  (`useInternalNode`), and the switch to the Inspector tab in the same
  task. Fixed with per-id flags (`apps/web/src/lib/state/id-flags.svelte.ts`,
  `SelectionState.isSelected` and `isOnlySelected`,
  `CanvasState.isInLasso`), a selection-only canvas update
  (`updateSelection` in `flow-elements.ts` builds only the tables whose
  selection changed and their lines; unit test PF-01.5), Svelte Flow's
  `nodesDraggable` instead of a flag per node, lines reading their end
  tables with `flow.getInternalNode`, and the Inspector tab switch in a
  task of its own. Local traces: the release went from 47 to 77 ms to 23
  to 50 ms (median about 32). CI on #406, three runs: PF-01.5 at 2,000
  tables clean in all; in one run both PF-01.4 and PF-01.5 had a 54 to 56
  ms task at 15% and passed on the test's own retry, on a slow runner.
  Watch: panning 2,000 tables at 15% itself is close to the budget on
  slow runners (not the lasso); the Tables list is not virtualized yet
  (a Performance rule in `11-ui-architecture.md`), and hiding its 12,000
  elements costs 10 to 15 ms when the Inspector opens.
- Canvas selection and editing (2026-12-02, #404 merged, worktree closed;
  issues #85 to #93, #399 to #401, #14, #29, #66): the real canvas is now
  built from the design preview's own components. Shared in
  `apps/web/src/lib/features/canvas-ui/`: the table card (`table-card/`,
  with the width rules `table-width.ts`), card geometry, the relationship
  line and its ends, the relationship popup, the context menus, the
  several-tables Inspector, the shortcuts sheet, the undo message, snap
  guides, lasso math and their overlay, Arrange, group regions and notes.
  The preview keeps its sample data, its scroll viewport and gestures;
  the real canvas keeps the render data mapping, Svelte Flow, node drag,
  handles and resize wiring. Built: Shift-click, the Shift-drag lasso,
  moving several, Select all, Escape and Delete, arrow-key nudge (0.8 s
  merge), cut, copy, paste and duplicate through the core (`objects.paste`
  takes `name_copies`, so pastes are always named as copies), undo and
  redo with the preview's labels and undo message, the right-click menus
  through the CommandRegistry, the several-tables Inspector, Arrange, snap
  guides, zoom to selection and the zoom menu (CV-17.4), the shortcuts
  sheet (Help and Ctrl/Cmd+/), corner and header-edge resize (TB-11.3,
  TB-11.4), the popup's flow arrow (RL-04.2), crow's foot by default, T and
  Table add in the middle of the view, the collapse chevron (TB-13.1), the
  preview's line grid, toolbar Note and Group, issue badges, and every
  double-click as in the preview (empty canvas adds a table, TB-01.3; a
  column opens its name in the Tables list, NV-02.4; a table opens it in
  the list, TB-03.1 and CV-13.1 reworded). File format version 2:
  `layout.relationships[id].flow_reversed`, with an upgrade step from 1
  and the core's `layout.flow` (`06-data-model.md`,
  `09-core-interface.md`). Tests: `canvas-behavior.spec.ts` runs the same
  steps on the preview and the real editor; `selection.spec.ts` for the
  real editor only; the CV-19.4 comparison covers several selected tables,
  the lasso, menus, the Inspector, snap guides, the sheet, the undo
  message and the expanded popup, and groups and notes join CV-19.3;
  PF-01.5 has a lasso then a pan with several selected. Owner decisions
  (2026-12-02): menus, the several-tables Inspector, the shortcuts list
  and undo wording are the preview's; 12 table colors stay (the preview
  has 6); at the 50% level each group border corner and folder icon may
  differ by up to 2 pixels (`11-ui-architecture.md`); the preview's line
  double-click bug fixed in the preview (it added a table instead of
  resetting the bend). Linux parity: the comparison repaints each object
  at its level, leaves out fully transparent connection dots below 100%,
  gives notes their own layer and group headers a no-op filter, on both
  pages alike. Product note for the owner: on Linux below 100% the real
  canvas draws text with LCD antialiasing and the preview without; the
  fix (the viewport in its own layer) moves lines by half a pixel, so it
  was left. Speed: a lasso no longer opens the first table in the hidden
  Tables list (it opens only for one selected table, as the preview does)
  and lasso steps no longer rebuild every node; CI at 2,000 tables 60 fps,
  no long task. Left (Next up 1 to 3): 11 criteria partly tested (SE-01.1,
  SE-03.1, SE-04.1, SE-04.2, SE-05.1, SE-05.4, SE-06.2, SE-08.2, SE-09.1,
  SE-10.1, SE-11.1: their group, note, lock and Tidy line parts, plus
  Backspace, a text field edit and undo of an edit and an import), TB-13.1
  saving, CV-02.3 dots, NV-02.3 a collapsed group, PF-01.5, CV-19.3 and
  CV-19.4 (hand-shaped lines, line labels, locked tables, issue badges and
  a selected group's toolbar still hidden), the 40-pixel lasso ring
  difference (cause not found), group rename and note writing on a
  double-click, presentation text.
- Canvas parity and speed (2026-12-02, #402 merged, worktree closed;
  issue #384): fixtures of both preview samples
  (`apps/web/tests/design-parity/preview-fixtures.ts`, rebuilt by
  `build-preview-fixtures.ts`, a Vitest check fails when a sample changes
  without a rebuild) and the pixel comparison
  (`tests/e2e/design-parity.spec.ts`, `design-parity-pages.ts`): both
  canvases in one run, each table and line screenshot from both and
  compared with pixelmatch (ISC; pngjs MIT), at 100%, 50% and 25%, a
  hovered and a selected table, a selected line with its popup, light and
  dark. Tolerance: a color threshold of 0.02, anti-aliased pixels left
  out, and at most 4 other pixels per object next to an anti-aliased one
  (shadows and blends differ by 1 to 3 of 255 levels between Svelte
  Flow's layer and the preview's). Left out until their slices: groups,
  notes, the grid, hand-shaped lines. 17 differences fixed (node height,
  hover is the preview's shadow and dots with no outline, 10px round
  connection dots at every zoom, header handles hidden, corner marks,
  comment icons, highlighted rows, tables without columns, collapsed
  headers, line color and width, the crow's foot middle stroke, line ends
  from our row geometry, shared row ends meet at the row's middle, routes
  avoid every table in view, enum types, the drop target outline).
  TB-04.3: `auto` gives the next of the 12 colors (`nextTableColor`,
  `tableColorPalette` in the protocol package, a conformance check).
  Speed: `performance-budgets.json` (PF-03.2, no task over 50 ms, at most
  10% dropped frames at 500 tables and 20% at 2,000), the `performance`
  CI job (`playwright.performance.config.ts`, tracing off, one worker,
  `bun run test:performance`), now a required check. The first CI run
  missed 50 ms at 2,000 tables and 15% (78 ms); fixed without touching the
  budgets: Bun patches to `@xyflow/svelte` (visible nodes kept in store
  order) and `@xyflow/system` (a node with no handle elements keeps its
  handles) in `patches/`, a stable node order, no layout read per pan
  step, fewer `viewport.set` requests, and keys, compact and collapsed
  nodes without handles. Then CI ran with no long task at 2,000 tables.
  Left: CV-19.3 (groups and notes in the comparison), CV-19.4's other
  states and PF-01.5's preview features come with their slices; the
  Blog's Media group region is not drawn on the real canvas. Preview
  note for the owner: the preview gives every new table blue, so it does
  not show TB-04.3.
- Close a diagram (2026-12-02, #382 merged, worktree closed; issue
  #247): File > Close (`file.close` in the registry, last in the File
  menu, no shortcut since Ctrl/Cmd+W closes the tab) and the top bar logo
  both `goto("/")`, so one `beforeNavigate` leave guard and one dialog
  serve PG-08.4 and PG-08.7, now worded "Save changes before leaving?"
  with Cancel, Don't save and Save. The logo has a tooltip (the shared
  `Tooltip` from `@dbtablesketch/ui`, its first use in the app, rendered
  in the header since a body portal fails axe's `region` rule), reusing
  `messages.backToDiagrams`. Leaving closes the core session and tab lock
  through the editor's `onDestroy`. Also fixed: a recovery draft race
  (`discardRecoveryDraft` now removes the draft before hiding the offer)
  and a PG-08.6 axe flake (waits for the File menu to close).
- Canvas relationships (2026-12-01, #380 merged, worktree closed; issues
  #63, #58): relationships through `RelationshipActions`
  (`commands/relationship-actions.svelte.ts`): draw from a column row's
  connection point (Svelte Flow draws the line, never connects; the row
  under the pointer is the target), Link to... in the column `...` menu
  (`link-column-dialog.svelte`, over the core's `search`), kinds, the
  popup (`relationship-popup.svelte`, placement in
  `relationship-popup-placement.ts`), selection with running dashes,
  context menu Delete, fanned-out ends, right-angle routing
  (`relationship-route.ts`) with a bend point (`layout.bend`), and the
  line notation setting in File > Diagram settings
  (`relationship-notation.ts`). Line ends follow the design preview
  (owner, 2026-12-01): each optional side shows at its own end (a nullable
  foreign key gives its end `0..*` and the crow's foot circle).
  Indexes through `IndexActions`: row icons (`ColumnRender.indexed`),
  Add index (Ctrl/Cmd+'), the index section under the columns in the
  Tables list (`index-list.svelte`, `index-row.svelte`), one primary
  key per table enforced by the core, and long generated names shortened
  with an 8-hex hash on export (`core/ts-core/index-names.ts`). The index
  section is in the Tables list only, not on the canvas node (recorded in
  `11-ui-architecture.md`). Fixed: the column drag (CO-13.3,
  `tables-panel/row-reorder-drag.svelte.ts`, shared with the index
  section) and the canvas theme (TH-01.3, `forceColorMode` plus our
  tokens on the background layer). Core interface additions are in
  `09-core-interface.md` with conformance checks. PF-01.4 (local
  measurement, headless Chromium, Apple M3, Playwright tracing off, since
  the app config's `trace: "retain-on-failure"` snapshots the page on
  every pointer move): 500 and 2,000 tables at 100% and 35% drop 0 to 1%
  of frames; 2,000 tables at 15% with 589 lines dropped 10 to 11% with 60
  and 65 ms tasks before two fixes (no list search per line in
  `relationshipRender`; `RenderCache` keeps unchanged objects) and 2.9%
  to 4.8% after, with one 56 ms task in one attempt of two: close to the
  budget. Next cheap steps: no hit path at the compact level, and skip
  lines with both ends off screen. Left: Link to does not refuse columns
  that are linked already (the canvas does).
- Playwright ports (#378, owner approved the AGENTS.md line): both
  Playwright configs read `E2E_PORT` (app 4173, site 4174 by default) and
  never reuse a server already on the port, so parallel worktrees each pass
  their own port and a run can no longer test another worktree's build.
- Canvas columns (2026-12-01, #369 merged, worktree closed; issues #31,
  #19): columns are edited through `ColumnActions`
  (`commands/column-actions.svelte.ts`, one `session.apply` each, sharing
  `commands/apply-edit.ts` with `TableActions`): add (Mod+Enter,
  `edit.addColumn`), rename, type, nullable, key type (Primary key moves
  the flag and makes the column not nullable), default, auto increment,
  unsigned, values, comment, move (drag grip and Alt+arrows), delete. The
  Tables list has column rows (`features/tables-panel/column-row.svelte`,
  `column-list.svelte`, `column-attributes.svelte`,
  `column-type-picker.svelte`); the `...` menu opens Attributes, the
  comment, move and delete. Core: type catalogs for MySQL (also MariaDB)
  and PostgreSQL in `core/ts-core/type-catalog/`, served by `catalog.get`
  (`TypeCatalogState` loads one per dialect); warning rule `unknown_type`;
  `view.set { show_comments }` (a per-user choice in `LayoutState`; with
  it, index and render heights add 18 per comment line); comment text in
  `ColumnRender` and `TableRender`; a PostgreSQL inline enum exports as
  `CREATE TYPE <table>_<column> AS ENUM`. All written into
  `09-core-interface.md`, `06-data-model.md` (Type catalog) and
  `11-ui-architecture.md`, with conformance checks. Tests:
  `core/ts-core/column-acceptance.test.ts`,
  `features/tables-panel/column-editing.test.ts`, `tests/e2e/columns.spec.ts`.
  Wiki `docs/wiki/editor/columns.md`; it and the changelog leave out SQL
  export, since the real editor has no export command yet. Left: CO-12.3
  (group regions do not grow with shown comments until groups are parent
  nodes, groups slice); a column of a named PostgreSQL enum shows `enum`
  in the type field, since `object.get` does not carry enum names; the
  `...` menu has no Link to yet (relationships slice). Known issue (owner,
  2026-12-01): dragging a column by its grip in the Tables list lets the
  dragged row float outside its table's list, over the previous table, and
  leaves an empty gap where it was, so the drop place is unclear
  (`features/tables-panel/column-drag.svelte.ts` moves only the dragged
  row with a transform and does not keep it inside the list). Fix: keep
  the row inside its list and move the other rows aside live; added as
  criterion CO-13.3 (owner, 2026-12-01), so its test runs in every CI run;
  fixed in #380.
- Merge settings (2026-12-01, #367 merged, maintenance worktree closed;
  #272, DR-01): REST returns a repository's merge settings only to a token
  that can write contents, and the owner decided (2026-12-01) CI gets no
  write token. `readRepositorySettings` (`scripts/ci/repo-settings.ts`)
  now reads them through GraphQL (`mergeCommitAllowed`,
  `squashMergeAllowed`, `rebaseMergeAllowed`, `mergeCommitTitle`), which
  the read-only workflow token can read; the acceptance job logs the source
  and the live DR-01.4 test always runs (it fails, not skips, when the
  settings are unreadable). `--apply` still writes through REST. The
  `REPOSITORY_SETTINGS_TOKEN` fallback is gone from `ci.yml` and
  `12-phase-0.md`; the owner can delete that secret and revoke its token.
- Canvas tables (2026-12-01, #364 merged, worktree closed; issues #1,
  #19, #31): the editor at `/d/<id>` draws the real document on
  `@xyflow/svelte` 2.0.3 (MIT) behind the viewport subscription, and the
  tables panel and inspector edit it through `TableActions`
  (`commands/table-actions.svelte.ts`, one `session.apply` per action).
  `/d/online-shop` keeps the design preview unchanged (owner,
  2026-11-30; kept until the owner confirms its deletion, 2026-12-01); its code moved into `features/design-preview/`, so
  `canvas/`, `tables-panel/` and `inspector/` hold only core-backed code.
  Built: `LayoutState` (shared by both editors), a `CommandRegistry`
  (menus, canvas controls and shortcuts show only built actions),
  `DiagramIndex`, `RenderCache`, `SelectionState`, `ViewportState`,
  `TableDetails`, `ExpandedTables`; the adapter `flow-elements.ts` (node
  type per level of detail, sizes and handles from our geometry, node and
  edge reuse); our own wheel handler; 12 table colors with six new theme
  tokens. Core: `group_id` in table render data, the light index uses the
  canvas geometry (header 34, row 26), a new column without a type takes
  `default_column_type` (all in `09-core-interface.md`). Groups and notes
  are drawn only, relationship lines drawn only (no selection or popup);
  dragging empty canvas pans until the lasso (SE-01). Accepted for now:
  the rename check compares names across schemas. Tests:
  `tests/e2e/canvas.spec.ts` (with `canvas-diagrams.ts`, any size),
  `tests/e2e/tables.spec.ts`, Vitest for the adapter, colors, index,
  shortcuts and `core/ts-core/table-acceptance.test.ts`. Columns were done in #369 (Canvas columns above).
  Not in this slice: CV-02.2 (EX-07), CV-11.1 (Add
  note and Add group), TB-08 (groups). The Tables list is not virtualized
  yet (NV-02).
- Canvas spike (2026-11-30, SPIKE-01, #305, worktree closed): branch
  `spike/svelte-flow-scale` (pushed at 9b838e9, never merged) holds the
  spike code, the raw results (`apps/web/tests/spike/results/`) and the
  full findings with how to reproduce them
  (`docs/plans/progress/canvas-spike.md` on that branch). Results taken
  into D5 (keep Svelte Flow, behind our culling path), D11 (targets and
  50% and 25% cut-offs confirmed; open point below about 12% zoom),
  `11-ui-architecture.md` (canvas adapter rules, PF-01.4 budgets, the
  `table-group` node type) and `09-core-interface.md` (`group_id` in
  table render data). Measured on an Apple M3 (8 GB, 120 Hz) with Chrome
  158 and Playwright's headless Chromium, `@xyflow/svelte` 2.0.3 and
  React Flow 13.0.3 (comparison only). Not measured: Firefox, Safari,
  slower laptops, CI runners, edits during a gesture.
- Import fixtures (2026-11-30, #361 merged, worktree closed): six real
  schema dumps in
  `apps/web/src/lib/core/ts-core/import/sql/fixtures/real-dumps/`, one
  folder each with the dump, its license and a README: MySQL Sakila (New
  BSD), Chinook (MIT), MediaWiki (GPL-2.0-or-later); PostgreSQL Pagila
  (PostgreSQL License), Chinook (MIT), AdventureWorks for Postgres (MIT).
  Left out: Northwind ports (Ms-PL or unclear) and MySQL `employees` (CC
  BY-SA 3.0). Dumped from `mysql:8.4` (`mysqldump --no-data --routines
  --skip-dump-date`) and `postgres:18` (`pg_dump --schema-only`), kept
  as the tools wrote them. `real-dumps.test.ts` checks counts against the
  source catalogs (`information_schema`, `pg_catalog`), the skipped
  statement kinds and the only expected warnings (Sakila's 15 `ON UPDATE
  CURRENT_TIMESTAMP`, Pagila's generated column). Importer fixes:
  constraint words per dialect (PostgreSQL columns named `key`, `index`,
  `fulltext` or `spatial` stay columns), statements on skipped
  (materialized) views listed as skipped, `ALTER INDEX ... ATTACH
  PARTITION` passed over. Partitions stay tables of their own (Pagila:
  55); folding them into the partitioned table is not done.
- Roadmap sync (2026-11-30, #358 merged, worktree closed): the 7 issues
  behind their ticked criteria (#50, #111, #247, #248, #281, #283, #284)
  are synced. `sync.ts` now keeps board Status in step with the
  acceptance status table (`boardStatusForAcceptance` in `config.ts`:
  Not started to Todo, In progress to In Progress, Accepted to Done,
  Dropped left as is; task issues keep their Status), reads the board once
  per run and sets only the Area, Phase, Target and Status values that
  differ (the per-item `fieldsHash` is gone), adds missing field options
  keeping existing ids, and reports closed issues the plan does not mark
  Done (it never reopens them). Owner approved: #1 (CV-01, closed by a
  stray keyword in #316), #255 (CR-06) and #279 (WS-01) reopened; Phase
  4b added to the board, NV-10 (#345) given it. Board: 292 Todo, 15 In
  Progress, 4 Done (PLAN-01 to PLAN-04); a dry run changes nothing. Tests
  name DR-07.1 to DR-07.3. Open question for the owner: add a DR-07.4
  criterion "board Status follows the acceptance status". Watch: a merged
  pull request with a closing keyword still closes its issue, and the
  next sync only reports it; reopen by hand.
- Earlier (2026-11-30): work was in the single folder for a while (#352)
  and every worktree from the first adviser setup was closed, its
  progress file folded in below. Merged on 2026-11-30, #329 to #353: the
  app design preview, CR-06 file format (#333), the TypeScript core (#343,
  #349, #353), storage (#346, #350), website docs, llms.txt, changelog
  page and the Pages guide (#344, #348, #351), PNG export and the new-user
  tour in the plan (#334, #347; NV-10 in Phase 4b), and the single-folder
  rule (#352). Criteria: 37 / 262. Merge each pull request once every
  check is green with `--match-head-commit` pinned to the verified commit,
  then watch the deploy and live tests.
- Storage handoff (2026-11-30): PG-08.1, PG-08.2, PG-08.5, PG-09.2 and
  PG-09.3 ticked. `CoreSession` (`apps/web/src/lib/state/`) holds the real
  document; `DiagramStorageController` (`features/diagrams/`) opens from
  browser storage or a file, saves, and saves to file; `BrowserStorage`
  (IndexedDB), `FileStorage` (File System Access with download fallback)
  and the recovery drafts store sit behind `StorageAdapter`. The canvas
  and panels still render the design preview sample; the title, saved
  state and counts are real. Branch `feat/storage-unsaved-changes`
  (pushed at `085a0ef`, no pull request) has PR 3: tab lock with a
  read-only banner and Edit here (PG-08.6), leave prompt and dialog
  (PG-08.4), Diagram settings (name), recovery drafts with Restore or
  Discard using `serialize` with `mark_saved: false` (PG-08.3). Left for
  PR 3: a PG-08.3 Playwright test (Save, rename, wait for the 1 s draft,
  close without unload, reopen, Restore), refresh the title from
  `session.summary()` on `changed`, route Edit > Undo and Redo to
  `session.undo()` and `redo()` for real documents, Make a copy through
  the core clipboard into a new session (DM-04.1; DM-04.2 needs import),
  the list's New diagram dialog, docs (`editor/saving.md`), changelog and
  `11-ui-architecture.md` Saving and recovery. Then PG-10 (deep link test,
  prefetch the worker chunk and test offline, Help > About from
  `app-info.ts`), PG-09.4 end to end, and PG-09.1 once import exists. The
  branch's `docs/plans/progress/storage.md` holds the full handoff; delete
  that file when merging develop into the branch.
- Core handoff (2026-11-30, import and export merged in #359, worktree
  closed): the temporary TypeScript core is in
  `apps/web/src/lib/core/ts-core/`, in a Web Worker behind `CoreClient`
  (`#lib/core`; the CR-02.3 lint rule and `import-boundary.test.ts` keep
  the UI out). Requests and operations are registries; changes go through
  `ChangeRecorder`, batches through `run-operations.ts`, undo and redo
  through `history.ts`. Every Phase 1 operation exists except
  `dialect.change` (DB-14, refused). Import: `import.parse` (returns the
  dialect it read), `import.apply` (through `objects.paste`, Keep both or
  Override, one undo step, refused while read-only), `import.discard`;
  long requests run as jobs (`core-job.ts`) with `progress` events
  carrying a `job_id` and `cancel` (also `new`, `open` or `close`)
  failing them with `cancelled`; inputs over 10 MB refused before
  parsing. The SQL DDL importer (`import/sql/`, MySQL, MariaDB,
  PostgreSQL) has a statement splitter and a statement kinds registry;
  session setup statements are passed over silently, everything else not
  read is listed as skipped with its line. `open` reads SQL into a new
  diagram named by the new `name` field; the app never keeps an SQL
  file's handle, so Save to file cannot write JSON over it. Exporters
  (`export/`): `sql` (dialect registry, `include_records`, foreign keys
  last as `ALTER TABLE`), `json` (refused for a read-only newer file),
  `dbml`; the scope is cut like a copy. Laravel, Blueprint, Adonis and
  Markdown for AI are Phase 2. Decisions: a one-column unique key becomes
  the column's unique flag; MySQL quoted numeric defaults on number
  columns import as numbers; `nextval(...)` and identity columns become
  `auto_increment`. The conformance suite
  (`packages/core-protocol/conformance/`, now with 10 checks for import
  and export) runs in process and in a real worker. Ticked (#359):
  IM-03.2, IM-03.3, IM-05.1 to IM-05.4, IM-05.6, IM-06.1, IM-06.2,
  IM-07.1, EX-02.1, EX-02.3, EX-06.1. Named tests exist but wait for the
  import dialog: IM-02.1, IM-03.1, IM-04.1, PG-09.1; EX-01.2 waits for
  image export to respect the scope. IM-05.5 ticked (#361). Left: EX-02.2,
  the import dialog (IM-01) and showing `open` warnings in the app, a
  `CR-05.1 ...` coverage test, then tick CR-05.1 and CR-05.2 (decide
  first whether `layout.auto`, CV-06, is Phase 1); CR-02.4 (restart the
  worker on failure, reopen the recovery draft, fail pending requests,
  show a toast); CR-02.2 (no main-thread block over 50 ms while importing
  1 MB of SQL, in Playwright); then tick CR-02.1. Protocol details are in
  `09-core-interface.md`.
- Website handoff (2026-11-30): WS-03.1 to WS-03.3, WS-05.1, WS-05.2 and
  WS-06.1 ticked. Left: WS-10.1 (rename the link crawler in
  `website/tests/e2e/site.spec.ts` to `WS-10.1 ...` and extend it to
  `/llms.txt`, `/llms-full.txt` and every page in `docsPageOrder`),
  WS-10.2 (rename the axe tests for `/` and `/docs/`), WS-10.3
  (Lighthouse CI: `@lhci/cli` after a license check, a `lighthouserc`, a
  `website.yml` step, then `bun scripts/ci/sync-required-checks.ts <n>
  --apply`). WS-02, the landing page, is deferred by the owner and kept
  as is; the site and docs show only what works today. WS-03.4 needs
  `editor/canvas.md`, `editor/import.md`, `editor/export.md` and
  `editor/keyboard-shortcuts.md`, each in its folder's `meta.json`
  (folders set `"defaultOpen": true`). WS-05.2's server part comes in
  Phase 1b. The Pages guide's fork, Pages and workflow commands are
  untried on a real account.
- App design preview (2026-11-30, worktree closed): #327, #329, #331, #336
  and #338 merged. The editor at `/d/online-shop` is an editable design
  preview on an in-memory sample (`apps/web/src/lib/features/design-preview/`,
  `PreviewDiagram` with command-shaped methods and undo; Phase 1 replaces
  it with `CoreClient` calls): Tables list with inline column editing and
  type picker, drag or Alt+arrow column reorder, relationships drawn by
  dragging with a popup and bendable lines, groups, notes with a toolbar,
  minimap, undo, quick fixes, File > Export submenu with every EX-11
  format plus PNG and a scope-first export dialog (only JSON downloads).
  No acceptance criteria ticked: their tests come with the real editor.
  Known limits: a free-spinning mouse wheel may pan instead of zoom
  (Ctrl or Cmd + wheel always zooms); dragging lines, note handles and
  connection dots is pointer only (keyboard linking is a column's `...` >
  Link to); fit to view never goes below 45%. The app suite has 29
  Playwright tests in `apps/web/tests/e2e/`.
- CR-06 file format (2026-11-30, #333, worktree closed):
  `packages/file-format` has the published JSON Schema (format_version 1;
  version 2 since #404 adds `layout.relationships[id].flow_reversed`),
  fixtures (valid, upgrade from a synthetic v0, newer, invalid), the
  reader (`readDiagramFile`), writer (`writeDiagramFile`), upgrade steps
  registry and file names; CR-06.1 to CR-06.3 ticked, CR-06 In progress.
  Left: CR-02 (the temporary core uses the reader for `open` and the
  writer for `serialize`, and refuses `apply`, `undo`, `redo`,
  `import.apply` and `serialize` while `read_only`), PG-09.4 (the editor
  enforcement test), the Rust `format/` module against the same fixtures
  (Phase 1b). Watch: Ajv compiles with `new Function`, so a Content
  Security Policy without `unsafe-eval` needs precompiled validators; the
  strict schema means every format change bumps `format_version`.
- Stage: Phase 0 (planning declared complete 2026-11-29). Merged into
  `develop` (each a merge commit, branch history kept): W2 workspaces
  (#313), W3 CI (#314), W4 version script (#315, plus the CodeQL fix #316),
  W5 acceptance check (#317), W6 roadmap checks (#318), W7 core protocol
  (#319), W8 app and UI skeletons (#320), W9 website and Pages deploy
  (#321), the live test fix (#322) and the WS-01.1 tick (#323, closed
  #279). The site is live at https://shibbir.me/dbtablesketch/. W9 has: `website/` (SvelteKit, mdsvex docs from `docs/wiki/`,
  Pagefind, changelog page, 404 redirect into the app),
  `scripts/build-pages-site.ts`, `website.yml` (build and test on pull
  requests, deploy and live tests on `develop`), six Playwright tests.
- Pages is already set to GitHub Actions and the `github-pages`
  environment allows `develop`; the site will be at
  http://shibbir.me/dbtablesketch/ (the owner's custom domain).
- W10 merged (#324, owner approved 2026-11-29). The "Core Protection"
  ruleset (on `develop` and `main`) allows only merge commits and requires
  21 checks plus CodeQL results; merge settings are merge commits only, PR
  title as commit title. After a pull request adds or renames a job, run
  `bun scripts/ci/sync-required-checks.ts <n> --apply`.
- Criteria: 23 / 261 ticked (DR-01.1 to DR-01.3, DR-02, DR-03, DR-06,
  DR-07, CR-01, WS-01). DR-01.4 waits for the `REPOSITORY_SETTINGS_TOKEN`
  secret (owner step).
- How work is done: one branch and pull request per workstream into
  `develop`, titled `chore:[#issue] ...`; tick criteria with `(#PR)` once
  CI is green, run `bun scripts/roadmap/sync.ts`, commit the updated
  `roadmap-issue-numbers.json`; merge with a merge commit
  (`gh pr merge <n> --merge --subject "<title> (#n)" --body "" --author-email
  shibbirweb@gmail.com --delete-branch`) only after checking every check,
  CodeQL included, in its own step.

## Update log

- 2026-11-29: Planning started. Research and feature inventory (233
  features, verified in three passes), scope with phases, decisions D1 to D16, code mode, data
  model, website plan and release plan written. Process copied from
  SendMock: PROGRESS.md, acceptance criteria, release channels.
- 2026-11-29: Commit identity set (MD. Shibbir Ahmed, shibbirweb@gmail.com).
  Core interface doc written (`09-core-interface.md`).
- 2026-11-29: Removed all references to other diagram products from the
  planning docs; the inventory and research are now written as our own plan.
- 2026-11-29: Created the public, empty GitHub repo shibbirweb/dbtablesketch.
  Planning docs stay local until Phase 0.
- 2026-11-29: Architecture researched (standard for Axum: layered, ports and
  adapters) and written with patterns and folder structure
  (`10-architecture.md`, D17).
- 2026-11-29: Bun chosen for all JavaScript and TypeScript (D18).
- 2026-11-29: Settled the data model and core interface questions: UUIDv7
  ids, `.dbts.json`, viewport kept out of the file, JSON plus DBML on the
  clipboard, `ts-rs` for TypeScript types, light index sent once then
  patched.
- 2026-11-29: UI architecture doc written (`11-ui-architecture.md`, PLAN-01).
- 2026-11-29: Settled the UI doc's questions: three zoom levels of detail,
  `virtua` for long lists, `mode-watcher` for dark mode.
- 2026-11-29: Phase 0 setup plan written (`12-phase-0.md`): ten workstreams,
  done-when, draft criteria, new dependencies.
- 2026-11-29: Phase 0 and Phase 1 acceptance criteria written: 132 features,
  249 criteria in five files (PLAN-04). Roadmap issue bodies now include each
  feature's criteria (applied on the next sync). CO-07 moved to Phase 2;
  RL-09 and NV-01 wording fixed.
- 2026-11-29: Roadmap synced to GitHub: 24 labels, 7 milestones, project board
  #8 with Area, Phase and Target fields, 310 issues (#1 to #310). Repository
  settings applied (topics, Discussions, private vulnerability reporting).
- 2026-11-29: Roadmap sync checked against GitHub: all 310 issues, labels,
  milestones and board fields match the plan.
- 2026-11-29: UI architecture doc reviewed (PLAN-01) and revised: stubs for
  off-screen relationship ends, table-handle fallback (and collapsed
  tables), names in the light index, `changed.ids` and `counts`,
  `render.get` for image export with our own SVG renderer, Svelte Flow's
  delete key, keyboard moves, selection box and minimap turned off, deep
  links on Pages through the website's `404.html` redirect, line notation as
  a diagram setting, names commit on Enter or blur, two-tab lock, clipboard
  fallback, keyboard layouts, focus never trapped, phase labels. Core
  interface, data model, PG-04 wording, site and Phase 0 plans updated to
  match; four criteria added (CV-03.3, EX-07.5, TH-04.5, WS-01.3; 253 now).
- 2026-11-29: Roadmap synced: issues #3, #117, #141, #262 and #279 updated
  with the review's changes; GitHub matches the plan again.
- 2026-11-29: Board statuses: PLAN-01 to PLAN-04 (#301 to #304) set to
  Done; the other 306 items stay Todo.
- 2026-11-29: Phase 0 plan reviewed and revised (`12-phase-0.md`):
  done-when uses `next minor`; every Phase 0 criterion now has an automated
  test path (repository settings test through the API, JUnit reports for
  the acceptance check, fake `gh` for the sync test, form schema check);
  each workstream adds its own CI job; `bun test` limited to `scripts/`;
  Dependabot security-only through `open-pull-requests-limit: 0`;
  workstream to issue table; `pr` job for title format and no AI
  attribution; squash into `develop`, merge commits into `main`; CodeQL
  through the ruleset's code scanning rule; conformance harness over a
  `Transport`; SPIKE-01 after W8; Node for Playwright; license check;
  dependency list completed. Bump table edge cases added to
  `08-releases.md`. Criteria: DR-01.2, DR-01.3, DR-03.2, DR-06.1, DR-07.1
  and DR-07.3 reworded, DR-01.4, DR-02.5 and DR-02.6 added (256 now).
- 2026-11-29: Roadmap synced: issues #272, #273, #274, #277 and #278
  updated. Found that #301 to #304 were closed by the board's "Auto-close
  issue" workflow when set to Done; GitHub otherwise matches the plan.
- 2026-11-29: Phase 0 and Phase 1 acceptance criteria reviewed and revised:
  README status table counts fixed and now checked by DR-06.2; Phase 2
  features pulled out of Phase 1 criteria (PG-09.1 `.dbml`, CV-08.1 command
  palette, DB-05.1 `#ddl=`), Phase 1 import layout stated (IM-05.6, `03`);
  CHECK and records kept by the core from Phase 1 (file intro); SE-04.2,
  CV-13.2, SE-03.3 and CO-13.1 aligned with the UI decisions; CV-12 is now
  canvas collapse (CV-12.2 added); RL-01.1 allows self-references;
  PF-01.4 measured as dropped frames and long tasks; EX-02.2 on MySQL 8.4
  and PostgreSQL 15 and 18 (verify); PG-10.2 with prefetching; IM-05.5
  fixture licenses; CO-06.2 identity; SE-07.1 group color. Added CR-02.4
  (worker crash), PG-08.6 (two tabs), NV-09.2 (keyboard layouts): 260
  criteria. UI doc: collapsed group anchors, Ctrl/Cmd+F over columns,
  prefetching. Core interface: `indexes` in import stats.
- 2026-11-29: Roadmap synced: 19 issues updated with the acceptance
  review's criteria; GitHub matches the plan.
- 2026-11-29: First commit on local `develop` (`chore:[#272]`): repository
  files, plan docs, acceptance criteria and roadmap sync scripts. Push
  pending approval.
- 2026-11-29: First commit pushed: `develop` created on GitHub and set as
  the default branch, `main` created from the same commit (`c0ae25f`). The
  roadmap issues' links into `docs/plans/` resolve.
- 2026-11-29: D7 storage model marked decided (one versioned JSON document
  per diagram, snapshots for history; the real-time part is confirmed with
  Phase 3). Plans README: next planning steps refreshed, 11 and 12 marked
  reviewed.
- 2026-11-29: Planning declared complete; Phase 0 started. W2 workspaces and
  skeletons: root `package.json` (Bun 1.4.4 workspaces, scripts on the Bun
  runtime), `bun.lock`, Cargo workspace (Rust 1.100.1, edition 2024,
  version 0.0.0) with `dbtablesketch-core` and one test, `Cargo.lock`,
  `tsconfig.base.json`, Prettier and ESLint configs, `rustfmt.toml`,
  `clippy.toml`, `.nvmrc` (Node 26.13.1, for Node-only tools). `plan.ts`
  type fixes and Prettier formatting of the roadmap scripts (output
  unchanged). AGENTS.md phase and tooling sections, CONTRIBUTING setup
  steps and the Phase 0 plan updated.
- 2026-11-29: Merge method changed: pull requests are merged with a merge
  commit, never squashed or rebased, so branch commits are kept. Updated
  `08-releases.md`, the W3 `pr` job and W10 rulesets in `12-phase-0.md`,
  DR-01.4 and DR-02.5, AGENTS.md, CONTRIBUTING and the pull request
  template. Every commit now follows the commit format.
- 2026-11-29: Roadmap synced: issues #272 and #273 updated with the
  merge-commit wording of DR-01.4 and DR-02.5.
- 2026-11-29: W3 CI: `.github/workflows/ci.yml` (no path filters, step-level
  no-ops, `passed` gate, actions pinned to SHAs) and `scripts/ci/`
  (`changes`, `gate`, `no-em-dash`, `links`, `schemas` with vendored
  SchemaStore schemas, `pr-check`, `licenses`, `workflow-gates`), 34 tests
  naming DR-01.2 and DR-02.1 to DR-02.6. ajv and ajv-formats added.
  Dependabot `bun` and `cargo` entries (security only). Own link check
  instead of lychee.
- 2026-11-29: W3 first CI run (PR #314): every job reported; `docs` failed
  on em-dashes in the vendored Dependabot schema and in two of our files
  (Prettier had turned a `\u2014` escape back into the character). The
  check now skips vendored `scripts/ci/schemas/` and builds the character
  from its code point.
- 2026-11-29: W3 CI green on PR #314 (all eight jobs). Ticked DR-01.2 and
  DR-02.1 to DR-02.6 (#314); DR-01 and DR-02 in progress (7 / 260 criteria).
- 2026-11-29: AGENTS.md Tooling: run `cargo clean` after local Rust builds
  and checks, so `target/` does not fill the disk.
- 2026-11-29: Roadmap synced: #272 and #273 show the ticked W3 criteria.
- 2026-11-29: W3 merged (#314) with a merge commit; first CI run on `develop`
  green. W4 version script: `scripts/version.ts` with the bump table, its
  edge cases, version copies, changelog and notes; 23 tests naming DR-03.1
  to DR-03.4; `version` CI job. `next minor` prints `0.1.0-beta.1`.
- 2026-11-29: W4 CI green on PR #315. Ticked DR-03.1 to DR-03.4 (#315);
  DR-03 in progress (11 / 260 criteria). Roadmap synced for #274.
- 2026-11-29: W4 merged (#315), but with the CodeQL check failing: CodeQL had
  been turned on and flagged `js/regex-injection` and
  `js/incomplete-sanitization` in `scripts/version.ts` (`notes <version>`
  built a regular expression from the argument), and the merge did not stop
  on the failing check. Fix: changelog headings and `Cargo.lock` entries are
  matched as plain text or read as TOML; no regular expression is built
  from input; a test proves a pattern-like argument is plain text. Merges
  now check every check, CodeQL included, first.
- 2026-11-29: CodeQL fix merged (#316); the scan of `develop` reports 0
  results, but the two alerts still show as open. W5 acceptance check:
  `scripts/acceptance.ts` (criteria, TypeScript and Rust tests, JUnit
  reports, README status line and table), 12 tests naming DR-06.1 and
  DR-06.2, `acceptance` CI job; `test-reports/` ignored.
- 2026-11-29: W5 green on PR #317 (14 checks, CodeQL included; the CI
  acceptance job read its JUnit report). Ticked DR-06.1 and DR-06.2 (#317);
  DR-06 in progress (13 / 260 criteria). Roadmap synced for #277.
- 2026-11-29: W5 merged (#317). W6 roadmap checks: `plan.ts --check`
  (duplicate IDs, IDs without an area, unplanned features) and
  `buildRoadmap()` refusing a broken plan; `sync.ts` refactored into
  `runSync()` with an injectable `gh`; `fake-gh.ts`; 14 tests naming DR-07.1
  to DR-07.3; `roadmap` CI job. Board Status is now set only for new items.
- 2026-11-29: W6 green on PR #318 (15 checks, CodeQL included). Ticked
  DR-07.1 to DR-07.3 (#318); DR-07 in progress (16 / 260 criteria).
  Roadmap synced for #278.
- 2026-11-29: W6 merged (#318); GitHub closed both CodeQL alerts as fixed.
  AGENTS.md gets a Naming section (human-readable names for files,
  variables, functions, classes and the rest). W7 core protocol:
  `packages/core-protocol` with request, operation and event maps kept in
  step with 09 by compile-time checks and a doc test, the conformance
  harness over a `Transport`, a stub core, 8 Vitest tests naming CR-01.1
  and CR-01.2; Vitest runs on Bun; `hello` may answer `core: "stub"` (09).
- 2026-11-29: License check fixed for Bun's isolated layout (real packages
  in `node_modules/.bun/`, symlinks elsewhere), which Bun switched to once a
  workspace package existed: it follows symlinks, counts each package once
  and fails when it finds none. Found because the count dropped from 111 to
  2 in W7.
- 2026-11-29: W7 green on PR #319 (15 checks; CI read the Vitest report, CR-01
  2 / 2 passed; 144 packages licensed fine). Ticked CR-01.1 and CR-01.2
  (#319); CR-01 in progress (18 / 260 criteria). Roadmap synced for #250.
- 2026-11-29: W7 merged (#319). W8 app and UI skeletons: `packages/ui` with
  five shadcn-svelte components from its CLI, theme tokens and a theme
  toggle; `apps/web` on SvelteKit 3 (config in the Vite plugin, `#lib`
  subpath imports, absolute asset paths), the app shell with name, version
  and channel, the `?route=` restore and a placeholder `/d/[id]`; Svelte
  plugins for Prettier and ESLint; `svelte-check` in `bun run check`; an
  `e2e` CI job with four Playwright tests (shell, theme toggle, axe in both
  themes, deep-link restore). License exceptions for `runed` and
  `svelte-toolbelt` (MIT files, no license field).
- 2026-11-29: W8 is PR #320 with all 16 checks green (e2e: 4 Playwright
  tests passed in CI). Paused at the owner's request before merging; the
  merge waits for the next session.
- 2026-11-29: Resumed: this PROGRESS.md update committed onto PR #320; it
  is merged when every check is green, then W9 starts.
- 2026-11-29: PR #320 (W8) merged after all 16 checks passed. W9 started on
  `chore/w9-website`: website skeleton, Pages build script, `website.yml`,
  first user docs; all local checks and both Playwright suites pass.
- 2026-11-29: PR #321 (W9) passed all 21 checks, including `website build`
  (6 Playwright tests) with deploy and live as no-ops on the pull request.
  WS-01.2 and WS-01.3 ticked (20 / 260); roadmap synced (#279 updated).
- 2026-11-29: PR #321 (W9) merged. The first deploy put the site live at
  https://shibbir.me/dbtablesketch/; 5 of 6 live tests passed, WS-01.1 failed
  because Pages reports an http URL that redirects to https. Fix on
  `fix/live-site-url`: the tests compare paths; all 6 pass against the live
  site locally.
- 2026-11-29: PR #322 merged; the redeploy from `develop` passed its live
  tests (6 Playwright tests against https://shibbir.me/dbtablesketch/).
  WS-01.1 ticked (21 / 260); roadmap synced.
- 2026-11-29: PR #323 merged (WS-01.1, 21 / 260; #279 closed). W10 started
  with the owner's go-ahead: merge settings (merge commits only, PR title)
  and the "Core Protection" ruleset (merge only, 21 required checks,
  CodeQL) applied; `repo-settings.ts`, `sync-required-checks.ts` and their
  tests on `chore/w10-rulesets`.
- 2026-11-29: PR #324 (W10) opened. In CI the workflow token read the
  ruleset (DR-01.1, DR-01.3 passed live) but not the merge settings, so
  DR-01.4 now uses an optional `REPOSITORY_SETTINGS_TOKEN` secret and is
  skipped without it. The owner asked for the website to look like
  SendMock's (shadcn style); that follows W10.
- 2026-11-30: PR #324 green on `d6f983f`: DR-01.1 and DR-01.3 passed live
  in CI (DR-01.4 skipped without the token secret). Ticked DR-01.1 and
  DR-01.3 (23 / 260); roadmap synced.
- 2026-11-30: PR #324 (W10) merged. Owner asked for the website to look
  like SendMock's, then allowed React and Next.js as in SendMock, then
  asked for its own database-table design: D16 changed; `website/` rebuilt
  with Next.js, Fumadocs and a blueprint grid design on
  `feat/website-nextjs`. 10 Playwright site tests pass locally (WCAG axe in
  both themes on three pages, the theme switch); responsive from 320px.
  PR #325 opened; all 21 checks passed on `1adfe77`.
- 2026-11-30: Owner could not change the theme by clicking light or dark
  and wanted no system choice: the website now has its own switch
  (`website/components/theme-switch.tsx`, Light and Dark buttons on
  `next-themes`) in Fumadocs' `themeSwitch` slot, with a Playwright test on
  the landing and docs pages. Pushed to #325.
- 2026-11-30: The theme switch still did nothing for the owner: the dev
  server was opened at 127.0.0.1, and Next 16 serves its dev scripts only
  to localhost, so the page never became interactive. `allowedDevOrigins`
  now includes 127.0.0.1 (dev server only); checked in Chromium, WebKit and
  Firefox. Caches cleared and the Pages site rebuilt.
- 2026-11-30: Owner asked for a large wordmark at the foot of the site, as
  SendMock has, then for something more unique than a cell or pixel fill:
  `website/components/footer-wordmark.tsx` draws DBTableSketch as a sketch
  on graph paper, a dashed construction outline at rest; on hover ink
  traces each letter slowly, a fill washes in and a selected-table frame
  (handles, `table: dbtablesketch` tab) appears. CSS only, instant with
  reduced motion. Pushed to #325.
- 2026-11-30: Wordmark hover improved on the owner's request: a pointer
  drags the selection frame across the word, the handles and table tab
  pop in, the letters ink one after another, a fill washes in and the grid
  glows; leaving fades back quickly. Pushed to #325.
- 2026-11-30: Wordmark follow-ups from the owner: it must not slow the
  site (pointer moves by transform only, `contain: layout paint`,
  `content-visibility: auto`; measured 60 fps with no slow frames at rest
  and during the hover with the CPU slowed 4x, 2 layouts per hover); after
  the drawing the letter under the pointer lights up; the whole band is
  the hover area; the resting outline is stronger so it reads at a glance.
- 2026-11-30: Wordmark parts and weight (owner): DB in the primary-key
  amber, Table in blueprint blue, Sketch in pencil with hatched shading,
  each inking in its own way; set in JetBrains Mono ExtraBold (already
  loaded) with thicker lines, since Space Grotesk 700 outlines felt light.
- 2026-11-30: Wordmark font (owner: not strong enough): the word was being
  squeezed to 65% of its width, thinning it. Now Archivo Black, sized to fit
  without squeezing; one weight, so its outlines have no seams (Unbounded's
  variable outlines showed overlaps when stroked). Inked DB and Table are
  near solid; only the grid fades at the bottom, not the letters.
- 2026-11-30: Wordmark font chosen by the owner from a comparison of ten:
  Dela Gothic One (one weight, clean outlines), sized to fit unsqueezed.
  Owner: the landing page and docs are good enough for now; the main app's
  design moves to its own worktree in this folder (`worktrees/app-design`,
  branch `feat/app-design`, ignored by git, Prettier and ESLint).
- 2026-11-30: The owner still did not like the footer wordmark and chose to
  remove it for now (component, styles and font); a new design can come
  later. Merging #325 next, then the app design worktree.
- 2026-11-30: PR #325 merged; the deploy and all 10 live tests passed. New
  footer wordmark on `feat/footer-wordmark`: the name drawn with
  relationship lines (no font), DB, Table and Sketch in their own ink and
  linked by dashed relationship lines; on hover it re-traces stroke by
  stroke, then a pointer spotlight brightens the strokes and grid nearby.
  The app design moved to the `worktrees/app-design` worktree
  (`feat/app-design`) for a separate session.
- 2026-11-30: Wordmark refinements (owner): Sketch drawn as a pencil sketch
  (three rough graphite passes per stroke with overshooting ends and a
  roughness filter); DB first in emerald, then in the site's own ink
  (black or white) at the owner's request, so no third colour. PR #326.
- 2026-11-30: PR #326 (wordmark) merged; its deploy and 10 live tests
  passed. Phone performance (owner): the pencil wobble is built into the
  line geometry (no SVG filter), the wordmark's tracing, link flow and
  spotlight and the hero's flowing lines run only with a real pointer, the
  spotlight layers are not rendered on touch screens and the wordmark is
  skipped until near the screen. Measured on an emulated Pixel 7 with the
  CPU slowed 6x: no running animations, no style or layout work and no slow
  frames at rest or after tapping the wordmark; about 10 MB of JS memory.
- 2026-11-30: App design preview: blueprint theme tokens in `packages/ui`
  and View > Theme (#259).
- 2026-11-30: App design preview: editor layout with the canvas, the left
  panel (Tables and Inspector tabs, resizable, remembered) and status bar
  (#94).
- 2026-11-30: App design preview: Tables panel with search and locate (#95).
- 2026-11-30: App design preview: Issues panel on the right (#245).
- 2026-11-30: App design preview: File, Edit, View and Help menus with
  shortcuts and disabled items (#98).
- 2026-11-30: App design preview: diagram list at `/`, docs and changelog
  (#247).
- 2026-11-30: App design preview pull request #327 opened into `develop`.
- 2026-11-30: #327's `pr` check failed on a merge commit with git's
  default message. With the owner's approval the message was rewritten
  (`chore:[#94] merge develop into feat/app-design`, same files) and
  `develop` merged again with a proper message, keeping both sides' update
  log lines. Always merge `develop` with `-m "chore:[#N] merge develop ..."`.
- 2026-11-30: Owner asked for quicker, more direct editing: the Tables list now opens the selected table in place for column editing, and the drag rules for relationships are written down (`11-ui-architecture.md`).
- 2026-11-30: App design preview: an editable sample with undo and redo; columns edited in place in the Tables list (#32).
- 2026-11-30: App design preview: groups, sticky notes, minimap and the canvas control bar (#72).
- 2026-11-30: App design preview: drag from a column dot to draw a relationship, drag to move tables, notes and groups (#63).
- 2026-11-30: App design preview: live issues with one-click fixes and link suggestions (#245).
- 2026-11-30: App design preview: tests for in-place editing, drawing relationships and fixes; docs and changelog (#32).
- 2026-11-30: Owner asked for movable relationship lines: one optional
  `bend_offset` per relationship in the layout (06-data-model.md), new
  criterion RL-09.2 (261 criteria).
- 2026-11-30: App design preview: drag a selected line's grip to move it,
  Reset line or double-click to put it back (#71).
- 2026-11-30: PR #327 (app design) merged (its branch restored for the
  worktree); deploy and live tests passed. New way of working (owner): the
  main folder is the adviser and features run in parallel worktrees, each
  with its own progress file in `progress/` (AGENTS.md, Parallel work).
  Second worktree: `worktrees/file-format` for CR-06 (#255).
- 2026-11-30: Laptop load (owner): heavy runs go through
  `scripts/run-exclusive.ts` (one Playwright or Rust run at a time across
  all worktrees, the others wait); Playwright uses at most 2 workers
  locally; sessions run only their package's tests while developing and
  leave the full matrix to CI.
- 2026-11-30: Adviser merged #330 and #329, restored `feat/app-design`,
  restarted the app-design session with a handoff in
  `progress/app-design.md`. README trimmed (owner): it says the app is
  under development (one line, no site link) and no longer lists future
  plans or the roadmap.
- 2026-11-30: Adviser merged #331, #332 and #333 (CR-06, 26 / 262
  criteria), restored both worktree branches. Owner requests sent to
  app-design: an Export submenu with every format and the export dialog,
  and drag to reorder columns (CO-13). PNG added to image export (EX-07,
  EX-07.1; issue #141 synced).
- 2026-11-30: Adviser merged #334 (PNG export in EX-07) and closed
  `worktrees/file-format` (owner): worktree and branch removed, its
  progress file folded into this one and deleted.
- 2026-11-30: Adviser merged #335 and #336 (Export submenu and dialog);
  started `worktrees/ts-core` (CR-02 temporary TypeScript core, CR-05
  conformance suite, owner choice); app-design no longer owns
  `apps/web/src/lib/core/`.
- 2026-11-30: Adviser merged #337 and #338 (column reorder, owner
  checked it works) and closed `worktrees/app-design` (owner): worktree,
  `feat/app-design` and `feat/column-reorder` removed, its progress file
  folded into this one and deleted. Only `worktrees/ts-core` is running.
- 2026-11-30: Adviser merged #339 and started `worktrees/storage` (owner
  choice) for static mode storage: PG-08, PG-09, DM-04, PG-10.
- 2026-11-30: CI acceptance job also runs the apps' Vitest suites (with
  `svelte-kit sync` first) for JUnit reports, so criteria tested in
  `apps/web` unit tests count; #341 (ts-core) sets up Vitest in
  `apps/web`.
- 2026-11-30: Started `worktrees/website` (owner) for WS-02, WS-03,
  WS-05, WS-06 and WS-10.
- 2026-11-30: Owner request: NV-10, an optional guided tour for new users,
  built last before 1.0. New Phase 4b (stable release, milestone 1.0.0)
  holds it; roadmap synced (issue created).
- 2026-11-30: Owner: back to a single folder, one branch at a time; no
  new worktrees. AGENTS.md's parallel work section replaced by "One
  folder, one branch at a time"; ts-core, storage and website close once
  their current pull requests merge.
- 2026-11-30: Merged #350, #351, #352 and #353; removed the storage,
  website and ts-core worktrees; folded their progress files into this one
  and deleted `docs/plans/progress/` and `scripts/worktrees-status.ts`.
  Every worktree is closed.
- 2026-11-30: Storage PR 3 resumed in the main folder on
  `feat/storage-unsaved-changes` (develop merged in, the branch's progress
  file removed; its handoff is in Resume here).
- 2026-11-30: Storage PR 3 finished in the main folder: `CoreSession`
  keeps the name and dialect from `diagram.summary`, Edit > Undo and Redo
  go to the core for real documents, Make a copy through the core
  clipboard, New diagram dialog on the list, PG-08.3 Playwright test,
  docs and changelog.
- 2026-11-30: #355 green; ticked PG-08.3, PG-08.4, PG-08.6, DM-04.1 and
  DB-01.1 (42 / 262). PG-08 has every criterion ticked but stays In
  progress until it ships in a beta (Definition of Done 9).
- 2026-11-30: Merged #355 (storage PR 3). Started core import on
  `feat/core-import-export` (work in progress, pushed, no pull request).
- 2026-11-30: Owner: the main folder is the adviser again, with one
  worktree at a time per task, removed once its task merges; worktree
  sessions keep `docs/plans/progress/<feature>.md`, folded into this file
  and deleted when the worktree is removed. AGENTS.md's "One folder, one
  branch at a time" replaced by "Adviser and one worktree at a time".
  Started `worktrees/core-import-export` from `feat/core-import-export`.
- 2026-11-30: #356 merged, deploy and live tests green. Owner: one
  maintenance worktree may run alongside the feature worktree (AGENTS.md,
  Adviser and one worktree at a time). Started
  `worktrees/roadmap-issue-sync` (#278) to check and sync the roadmap
  issues and board Status.
- 2026-11-30: Merged #358 (roadmap issue sync, #278): 7 issues synced,
  board Status follows the acceptance status from now on, #1, #255 and
  #279 reopened, Phase 4b added. Folded
  `docs/plans/progress/roadmap-issue-sync.md` into this file, deleted it
  and removed `worktrees/roadmap-issue-sync`.
- 2026-11-30: Merged #359 (core import and export, #251). Ticked IM-03.2,
  IM-03.3, IM-05.1 to IM-05.4, IM-05.6, IM-06.1, IM-06.2, IM-07.1,
  EX-02.1, EX-02.3 and EX-06.1 (#359); IM-02.1, IM-03.1, IM-04.1, PG-09.1
  and EX-01.2 wait for the import dialog and image export. Added and
  ticked DR-07.4 (board Status follows the acceptance status; its tests
  renamed from DR-07.2 and DR-07.3). 56 / 263. Folded
  `docs/plans/progress/core-import-export.md` into this file, deleted it
  and removed `worktrees/core-import-export`; started
  `worktrees/import-fixtures` for IM-05.5 (owner).
- 2026-11-30: Owner noticed the editor has no way to rename a group or
  pick its color (only a hidden header double-click rename in the design
  preview). Color was planned (GR-05.1); renaming an existing group had no
  criterion. Added GR-05.2 (rename by header double-click, context menu
  or inspector; color from the group palette in the context menu or
  inspector; one undo step each), the group inspector in
  `11-ui-architecture.md` and the inventory line. 56 / 264.
- 2026-11-30: Merged #361 (real dump fixtures, #125): six schemas, three
  per dialect, three importer fixes; ticked IM-05.5 (57 / 264). Folded
  `docs/plans/progress/import-fixtures.md` into this file, deleted it and
  removed `worktrees/import-fixtures`.
- 2026-11-30: Owner chose to run SPIKE-01 before building the real canvas.
  SPIKE-01 done in `worktrees/canvas-spike` (branch
  `spike/svelte-flow-scale`, never merged): keep Svelte Flow behind our
  viewport subscription (107 to 120 fps at up to 5,000 tables in Chrome;
  Svelte Flow alone fails past 500); D11 targets and cut-offs confirmed,
  drawing below about 12% zoom left open. Results taken into D5, D11,
  `11-ui-architecture.md` and `09-core-interface.md`; worktree removed.
  Next up 1 is now the real canvas, tables and columns first.
- 2026-12-01: The real canvas on Svelte Flow with tables merged (#364):
  canvas foundation and tables through the core, `/d/online-shop` kept as
  the design preview. 40 criteria ticked (97 / 264); CV-16.2, TB-06.2 and
  TB-07.2 wait for tests that name them first, CV-11.1 for Add note and
  Add group. Worktree removed; columns are next. The roadmap sync tests
  now start from a plan with every feature not started, so ticking
  criteria no longer breaks them (they assumed CV-01 was Todo).
- 2026-12-01: Roadmap synced after #365 (24 issues updated, board 261
  Todo, 45 In Progress, 5 Done); the columns worktree started from Next
  up 1.
- 2026-12-01: Merge settings read through GraphQL with the workflow token
  (#367): DR-01.4 passes in CI and is ticked, so all 25 Phase 0 criteria
  are ticked (98 / 264). The `REPOSITORY_SETTINGS_TOKEN` secret is no
  longer used. Maintenance worktree removed.
- 2026-12-01: Columns on the real canvas merged (#369): type catalogs,
  `catalog.get`, `unknown_type`, Show comments and the column editing UI,
  all through the core. 33 criteria ticked (131 / 264); CO-12.3 waits for
  group regions. Worktree removed; relationships and indexes are next.
- 2026-12-01: Roadmap synced after #370 (17 issues updated, board 244
  Todo, 62 In Progress, 5 Done); the relationships and indexes worktree
  started from Next up 1.
- 2026-12-01: The owner found a column drag-to-reorder bug (the dragged
  row leaves its table's list and an empty gap stays behind); recorded
  under Canvas columns and added to the running relationships and indexes
  worktree, to fix with IX-03's index drag. Added CO-13.3 for it, so a
  test naming it must exist and runs in CI (131 / 265).
- 2026-12-01: Added PG-08.7 (owner request): File > Close and the logo go
  back to the diagram list, asking first about unsaved changes; the real
  editor had no way back. Next up 2, after relationships and indexes
  (131 / 266). Roadmap issue hashes recorded after the CO-13.3 sync.
- 2026-12-01: The owner found the canvas dark in the light theme (Svelte
  Flow follows the system theme, not the app's). Added TH-01.3 so its test
  always runs (131 / 267) and gave the fix to the running relationships
  and indexes worktree, which is editing `canvas-view.svelte`.
- 2026-12-01: Owner decisions: the grid style becomes a per-user choice,
  dots or the preview's lines (CV-02.3), and the minimap (CV-04) moves
  from Phase 2 into Phase 1 with three criteria. Next up 3, after Close
  (133 features, 131 / 271).
- 2026-12-01: Owner decision: the design preview stays until the owner
  confirms its deletion; it is the reference for what the real canvas
  still lacks. Next up 1 no longer deletes it.
- 2026-12-01: Owner decision: the design preview is for development only
  (`bun run dev` and the test build); the deployed app leaves it out.
  Started as a maintenance worktree.
- 2026-12-01: Owner decision, replacing the earlier one: the design preview
  stays on GitHub Pages until the first stable release, then lives in the
  dev server only (flag on by default, off for `stable` builds, and a
  first-stable step in `08-releases.md` turns it off for every Pages
  build). The running maintenance worktree was told.
- 2026-12-01: Design preview behind a build flag merged (#378): on in every
  build until the first stable release, off for `stable` builds or with
  `PUBLIC_DESIGN_PREVIEW=false`, checked by a build test in CI; Playwright
  takes its port from `E2E_PORT` and never reuses another server.
  Maintenance worktree removed.
- 2026-12-01: Relationships and indexes merged (#380), with the column drag
  fix (CO-13.3) and the canvas theme fix (TH-01.3); line ends follow the
  design preview (owner decision). 24 criteria ticked (155 / 271). PF-01.4
  close to its budget at 2,000 tables and 15% zoom (local numbers in the
  Canvas relationships handoff). Worktree removed; Close is next.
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
- 2026-12-09: Static mode on Pages merged after part 2 (#489, the
  owner's choice): Help > About (PG-10.3) and newer files read-only
  (PG-09.4) ticked (296 / 349); the plan archived in
  `docs/plans/archive/static-mode-on-pages/`; PG-10.1 and PG-10.2 go to a
  new plan (Next up 1); the saving bullet and the log lines up to
  2026-12-06 moved to HISTORY.md.
- 2026-12-09: Offline after load and Pages deep links merged (#496, plan
  in `docs/plans/archive/offline-and-deep-links/`, part issues #493 to
  #495): part 1 (Opus) prefetches both routes' code, the preview editor
  and the core worker's script after start; part 2 (Opus) tours the
  Phase 1 features offline and checks every request stays on the app's
  origin (no app fix needed); part 3 (Sonnet) adds the Pages deploy and
  deep link tests. Every part passed its first check. PG-10.1 and
  PG-10.2 ticked (298 / 349); website tests WS-10 are Next up 1.
- 2026-12-10: Website tests merged (#501, plan in
  `docs/plans/archive/website-tests/`, part issues #498 to #500): part 1
  (Sonnet) names the link crawler WS-10.1, now starting from every page,
  and the axe tests WS-10.2; part 2 (Opus) adds the WS-10.3 Lighthouse
  test (D2: `lighthouse` in a Playwright project, no new CI job);
  part 3 (Sonnet, D5) found every budget met and marked the pull request
  ready. Every part passed its first check. WS-10.1 to WS-10.3 ticked
  (301 / 349). `website live` found red on `develop` since #480 (WS-01.3
  deep links on the live site, and the Cloudflare beacon in PG-10.1's
  script check); fixing it is Next up 1.
- 2026-12-10: Website live fixed (#505, plan in
  `docs/plans/archive/website-live-fix/`, one Sonnet part, #504): the
  live job tests the final `https` address and the PG-10.1 script check
  ignores scripts from other hosts. Green on `706a0cf`; the first live
  Lighthouse run scored 100 in all four. The Phase 0 review is Next up 1.
- 2026-12-10: Phase 0 review merged (#512, plan in
  `docs/plans/archive/phase-0-review/`, part issues #508 to #511): parts
  1 to 3 (Opus) checked `12-phase-0.md` in three slices (R01 to R83),
  part 4 (Sonnet) brought the doc up to date and filed the gaps #513,
  #514 and #515. Stage row now Phase 1. The D12 and D11 details are Next
  up 1, the review's gaps Next up 2.
- 2026-12-10: AGENTS.md says Phase 1 (#517). D11 and D12 decided by the
  owner: the memory panel (Next up 1) and the drawing below about 12% zoom
  (PF-01.6 added, Next up 2); the owner chose to plan the review gaps #515
  and #514 (Next up 3) and turns #513 on themselves.
- 2026-12-10: Memory and performance panel merged (#523, plan in
  `docs/plans/archive/memory-panel/`, part issues #519 to #522): part 1
  (Opus) the metrics, part 2 (Opus) the View setting, status bar summary
  and popover, part 3 (Sonnet) the 80% warning, part 4 (Sonnet) the e2e
  tests. PF-02.1 to PF-02.3 ticked (304 / 350). PF-01.6 is Next up 1.
- 2026-12-10: Low zoom drawing merged (#529, plan in
  `docs/plans/archive/low-zoom-drawing/`, part issues #525 to #528): part 1
  (Opus) fixed the saved view on large diagrams and measured, part 2
  (Opus) the rectangles layer, part 3 (Opus) the switch, part 4 (Sonnet,
  then Opus) the tests and a click fix. PF-01.6 ticked (305 / 350), D11
  updated to 15% and 500 tables. The review gaps are Next up 1; the
  owner allows independent tasks in parallel worktrees (2026-12-10). 24
  features with ticked criteria set from Not started to In progress.
- 2026-12-10: The `pr` check fix for Dependabot merged (#531, one Sonnet
  part, #515 closed). Two tasks run in parallel worktrees: the
  acceptance check's test results (#536) and the dialect criteria (#540).
- 2026-12-10: #541 merged. Dependabot pull requests never get CodeQL's
  required checks; the owner chose to redo them as our own pull
  requests, starting with #491 (setup-node 7.2.0).
- 2026-12-11: The acceptance check's test results merged (#536, parts
  on Opus, Sonnet, Opus; #514 closed) and the dialect criteria merged
  (#540, parts on Opus, Opus, Sonnet; DB-04.1 to DB-08.1 ticked,
  312 / 350); both plans archived. Schema issues EX-12 (#546) started in
  a third worktree at the owner's request; the preview's extra
  warnings and the Ubuntu 26.04 Chromium install are Next up 2 and 3.
- 2026-12-11: #547 (the fold) merged. The Chromium jobs move to
  `ubuntu-24.04` (#548), since Ubuntu 26.04's newest image fails
  Playwright's system packages.
- 2026-12-11: Schema issues merged (#546, parts on Opus; EX-12.1 to
  EX-12.3 ticked, 315 / 350), the plan archived; the Chromium jobs on
  Ubuntu 24.04 (#549). Two more tasks started in parallel worktrees at
  the owner's request: hosted database dumps (#556, DB-03) and
  performance budgets (#557, PF-03).
- 2026-12-11: Hosted database dumps merged (#556, parts on Opus, Opus,
  Sonnet; DB-03.1 ticked, 316 / 350), the plan archived. Performance
  budgets part 1 passed (826 ms import against 1000 ms); part 2 runs.
- 2026-12-11: GitHub sync checked (`sync.ts --dry-run`: 338 issues, no
  drift). Fixed: SE-07 (Dropped) closed as not planned like TB-08 and
  GR-08; CV-06 moved to Phase 2 and 0.3.0 (the Phase 1 import bullet
  named it in passing, so the roadmap read it as Phase 1). The owner
  keeps Definition of Done item 9: the 133 features with every
  criterion ticked stay In Progress until `0.1.0-beta.1`, then one fold
  marks them Accepted.
- 2026-12-11: Performance budgets merged (#557, parts on Opus, Opus,
  Sonnet; PF-03.1 and PF-03.2 ticked, 318 / 350), the plan archived;
  CV-06 roadmap fix merged (#560). Three 0.1.0 tasks run in parallel:
  #570, #571, #572.
- 2026-12-11: Locate and search (#570) and the menu bar and left panel
  (#571) merged; CV-08.1, CV-08.2, NV-07.1, NV-05.1, NV-05.2, NV-01.1
  ticked (324 / 350); both plans archived. Running: #572, #577, #581,
  #585.
- 2026-12-11: Notes export and tooltips (#572) and arrange and undo (#577)
  merged; SN-05.1, NV-06.1, SE-04.1, SE-10.1 ticked (328 / 350); both
  plans archived. The theme (#581) and keyboard layouts (#585) are done
  and merging; PF-01 (#591) runs.
- 2026-12-11: The light and dark theme (#581) and keyboard layouts (#585)
  merged; TH-01.1, TH-01.2, NV-09.2 ticked (331 / 350); both plans
  archived. PF-01 (#591) runs.
- 2026-12-11: Release workflows merged (#598, parts on Opus, Opus, Opus,
  Sonnet; DR-04.1, DR-04.3, DR-04.4 ticked, 334 / 350); dry runs on
  `develop` print `0.1.0-beta.1` and publish nothing. TH-04 (#604) is
  planned and audited, waiting for PF-01 (#591).
- 2026-12-11: Large diagram rendering merged (#591, five parts on Opus;
  PF-01.1, PF-01.2, PF-01.3, PF-01.5 ticked, 338 / 350); the plan
  archived. The owner asked for a single part session at a time again;
  TH-04 (#604) parts 2 to 5 run next.
- 2026-12-11: Keyboard and screen readers merged (#604, parts 2 to 4 on
  Opus, part 5 on Sonnet; TH-04.1 to TH-04.5 ticked, 343 / 350); the plan
  archived. `develop`'s performance job missed PF-01.4 and PF-01.5 at
  2,000 tables at 15% on the two runs after #591 and passed on re-run
  (near-misses, follow-up kept). CV-19 next.
- 2026-12-11: Canvas pixel parity merged (#614, parts on Opus, part 5 on
  Sonnet; CV-19.3, CO-12.4, RL-08.2 ticked, 346 / 352); the plan archived.
  Part 6 was blocked with the cause of the 2,000 table pan near-misses
  found; Q6 decided with the recommended option (D10): merged after one
  re-run of the performance job, the fix is #617. CV-19.4 waits for the
  owner on D7. #617 next.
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
