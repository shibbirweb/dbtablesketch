# 04 - Decisions

Status: draft (2026-11-29)

Each decision lists the options and a recommendation. Mark it "Decided" with
the date once settled.

## D1. Project license

Options
- AGPL-3.0: anyone offering a modified version as a hosted service must
  publish their changes. Lets us reuse code from other AGPL projects with
  attribution.
- MIT or Apache-2.0: easier for companies to adopt, but allows closed hosted
  forks. We cannot copy AGPL code.

Recommendation: AGPL-3.0, unless wide commercial adoption matters more.

Status: decided 2026-11-29: AGPL-3.0.

Consequences
- Code from other AGPL-3.0 projects may be reused, keeping their copyright
  notices and crediting them
- Dependencies must be AGPL-compatible (MIT, Apache-2.0, BSD, MPL-2.0 and
  similar are fine); check licenses when adding crates and npm packages
- Add the full license text as `LICENSE` at the repo root when the code
  repo is set up, plus a short notice in the README
- Server mode must offer its source to users (for example a "Source code"
  link in the app footer pointing to the repo), so modified deployments can
  easily comply

Open follow-up: a contributor license agreement (CLA) is only needed if we
might sell commercial licenses or relicense later. Decide before accepting
the first outside contribution.

## D2. Backend language

Decided 2026-11-29: Rust.

## D2a. Feature availability

Decided 2026-11-29: all features are available to every user. No plans, paid
tiers, seat limits, table limits, credits, watermarks or feature flags tied
to payment. Any limits (for example AI usage or public sign-up) are optional
instance settings an admin can turn on, off by default.

## D3. Rust backend building blocks

Candidates confirmed row by row (Status below); versions are pinned exactly when the server crate starts (SV-01).

| Concern | Candidate | Why |
| --- | --- | --- |
| HTTP framework | Axum on Tokio | Most used async web stack, good websocket support |
| Database access | SQLx | Compile-time checked SQL, supports SQLite and Postgres |
| Migrations | SQLx migrations | Same tool, runs at startup |
| Real-time sync | Operations in the server's order over a WebSocket (axum's `ws`), run by the core on both sides; not `yrs` | The core keeps the model's rules, which a merge does not know (D26) |
| SQL DDL parsing | sqlparser-rs, pinned exactly, behind our own statement splitter and a reader over its tokens, with token pre-passes for `AS IDENTITY (SEQUENCE NAME ...)` and two PostgreSQL forms 0.64.0 does not parse | Dialects for MySQL, PostgreSQL, SQL Server, SQLite. Spike #306: reads every diagram statement in 13 real MySQL and PostgreSQL dumps except that identity form (fixed by the pre-pass); a 1 MiB dump in 75 ms native |
| SQL formatting (TL-01) | Our own formatter in the core, over sqlparser's tokenizer (already a dependency, keeps comments as tokens), built into `import.wasm` beside the importers (`sql_format/`, built 2026-12-24; the importer's own scan finds statements and comments, sqlparser reads the code between them); decided 2026-12-19 (phase-2-criteria part 2) | sqlparser's `Display` drops comments and rewrites the text; the `sqlformat` crate (0.5.1, MIT or Apache-2.0, checked 2026-12-19) has indent, keyword case and widths, but not data type, function and identifier case, AND and OR placement or semicolon placement, which TL-01 lists. Its layout rules may be reused with its license notice |
| Auth | argon2 password hashing, session cookies, openidconnect crate for SSO | Standard, no external service |
| Sessions | Our own `sessions` table through SQLx: the cookie holds an opaque random token (32 bytes from the OS), the table only its SHA-256 hash, with the user, created, last used and expiry times | Works the same on SQLite and PostgreSQL behind one repository port, no session crate with its own schema; a leaked database holds no usable token; sign out everywhere is one delete by user |
| Sign-in rate limit | In memory in the auth service, keyed by client address and by email with client address | Needs the email as a key, which a per-route limiter does not give; no crate until the REST API's limits (AP-10, MC-06, Phase 4) need one |
| Command line, settings and logs | clap (with environment variables), a TOML settings file read with serde, tracing with tracing-subscriber (text or JSON) | Standard in the Axum ecosystem; one settings struct gives the flags, the variables and the documented defaults |
| Serving frontend | Embed built assets in the binary (rust-embed or similar) | One binary, one Docker image |
| API docs | utoipa (OpenAPI generation) | Covers AP-11 |
| Image and PDF export | Frontend (browser) for images and the docs PDF (`09-core-interface.md`, `render.get`) | Rendering in the browser keeps static mode complete; the server renders nothing |

Status: decided 2026-12-12: HTTP framework (Axum on Tokio, as D17),
database access and migrations (SQLx; migrations run at startup from
`migrations/sqlite/` and `migrations/postgres/`; which databases is D6),
SQL DDL parsing (spike #306; WASM sizes confirmed by spike #307 in D10),
auth for Phase 1b (argon2id through the `argon2` crate at its defaults,
the OWASP minimum `m=19456, t=2, p=1`; session cookies), sessions, the
sign-in rate limit, command line, settings and logs, serving the frontend
(rust-embed) and image and PDF export (browser only). Decided by their
phase: real-time sync in Phase 3 (RT-01, D26, in place of SPIKE-05), SSO with
`openidconnect` and mail with `lettre` in Phase 3 (TM-08, SV-11, D25), API docs with utoipa in Phase 4
(AP-11). Every crate here is MIT or Apache-2.0, compatible with
AGPL-3.0.

Checked by spike #306 (2026-12-12, branch `spike/sqlparser-coverage`, never
merged; plan and findings in `archive/sqlparser-coverage/`): sqlparser
0.64.0 read the 13 SQL dumps the TypeScript importer is tested on (online
shop, five hosted database dumps, six real `mysqldump` and `pg_dump`
outputs). Statement by statement it parses 2610 of 2928; 310 of the 318
failures are statements a diagram does not need. The extracted tables,
columns, relationships, indexes, comments and enums match the TypeScript
importer by name on 12 of 13 dumps; Pagila loses one table and one index
to two PostgreSQL forms fixed on sqlparser's main after 0.64.0 (#2816,
#2820), where all 13 match every catalog count. The identity form
`ADD GENERATED ... AS IDENTITY (SEQUENCE NAME ...)` needs a token pre-pass
(proved on its 6 statements). A generated 1 MiB dump reads in 75 ms native
(the TypeScript importer: 53 ms on Bun); WASM speed is not measured
(verify). What CR-03 builds around it: its own statement splitter
(`DELIMITER`, psql meta commands, `COPY` data), tokenizing once; a reader
that resolves foreign keys at the end, reads MySQL prefix lengths
and table comments from table options, and slices expression text from
the source. Built in #681 (2026-12-13), the reader reads sqlparser's
tokens, not its AST, since the AST cannot give text back as written
(`DataType` has no span, `Display` rewrites it); sqlparser still decides
whether a statement can be read, and pre-passes add `STORED` to a
virtual generated column and drop the `ONLY` of `CREATE INDEX ... ON
ONLY`, so all 13 dumps give the TypeScript importer's payload; the first release after 0.64.0, pinned exactly and upgraded in
its own pull request that runs the 13 dumps (0.x: 19 breaking changes in
0.64.0); a time limit on the import worker (upstream #3000).

## D4. Shared core crate (native and WASM)

Idea: put the diagram model, DDL import, SQL and framework export, and schema
validation in one Rust crate. Compile it natively for the server (API, MCP,
imports) and to WASM for the browser (offline playground, instant
import and export without a round trip).

Pro: one implementation of the hardest logic, consistent results everywhere.
Con: WASM bundle size and build tooling to manage.

Recommendation: yes, design the core crate this way from the start.

Status: decided 2026-11-29 as a consequence of D10. Static mode has no
server, so import, export and validation must run in the browser. The core
crate avoids writing that logic twice (Rust and TypeScript).

## D5. Frontend framework and canvas library

Options
- Vue 3 + Vue Flow
- React + React Flow (xyflow), the most widely used node-graph library
- Svelte + Svelte Flow
- Custom SVG or canvas renderer (most control, most work)

Needs: viewport culling for large diagrams (CV-03), minimap, custom nodes for
tables with per-column handles, groups as parent nodes.

Status: decided 2026-11-29: Svelte 5 + Svelte Flow.

Why
- Lowest memory and fastest updates of the options with a mature diagram
  library: compiled, no virtual DOM, fine-grained reactivity (runes) so
  editing one column updates only that element
- Svelte Flow is built by the xyflow team (same as React Flow) on the shared
  `@xyflow/system` core: pan, zoom, minimap, edges, custom nodes, parent
  nodes for groups
- Smaller framework bundle, faster first load on GitHub Pages

Trade-offs accepted
- Smaller ecosystem and hiring pool than React
- Svelte Flow has fewer examples and add-ons than React Flow

Check: the canvas spike measures Svelte Flow against React Flow at 500,
2,000 and 5,000 tables before Phase 1 starts.

Checked by SPIKE-01 (2026-11-30, branch `spike/svelte-flow-scale`, see
D11): keep Svelte Flow (`@xyflow/svelte` 2.0.3), but only behind our
viewport subscription. On its own it fails past 500 tables (5,000 tables:
18 s load with a 12 s task, 5 to 21 fps panning in Chrome). Behind our
culling path it holds 107 to 120 fps on every pan, drag and lasso at 500,
2,000 and 5,000 tables in Chrome on a 120 Hz Apple M3, loads in 1 to 2.5 s
and keeps about 10 MB of heap. React Flow 13 on its own does better than
Svelte Flow on its own, but worse than our path (5,000 tables: 9 s load
with a 2.7 s task, 4 times the heap, 54 fps zoomed out against our 107),
so there is no case for switching.

## D6. App database

Recommendation: SQLite by default, Postgres optional (both through SQLx).

Status: decided 2026-12-12: SQLite by default and PostgreSQL optional,
both in Phase 1b (SV-07), both through SQLx behind the same repository
ports (D3). Reasons: SQLite needs no setup, so `docker run` with one volume
is a whole instance (SV-02.6); a team that already runs PostgreSQL can use
it; and adding a second database after instances hold data is harder than
keeping two from the first migration.

- Configuration: `DBTABLESKETCH_DATABASE_URL` (flag `--database-url`, key
  `database_url`). Not set: a SQLite file `dbtablesketch.sqlite3` in the
  data folder (`DBTABLESKETCH_DATA_DIR`), in WAL mode with a busy timeout
  and one writer connection. `postgres://` or `postgresql://`: PostgreSQL.
  `sqlite://<path>`: a SQLite file elsewhere.
  `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` (default 30) is how long startup
  waits for PostgreSQL.
- Migrations: one folder per database, `migrations/sqlite/` and
  `migrations/postgres/`, with the same versions and names (a test checks
  it), applied at startup. A database migrated by a newer version stops the
  older binary.
- Documents are stored as text in both databases, exactly as the editor
  sent them, not as PostgreSQL `jsonb`: the round trip is byte for byte and
  the server never queries inside a document (name, dialect and the list
  fields are copied into columns on save).
- CI: the server's repository and API tests run on SQLite, then once more
  against a PostgreSQL service container on the oldest major version
  PostgreSQL still supports (15 on 2026-12-12, verify), from one test list.
- Switching databases moves no data; a new database starts at setup.
  Moving an instance means copying its data folder (SQLite) or the
  PostgreSQL database.
- Email (decided with D6, 2026-12-12): no Phase 1b feature needs to send
  mail, so SMTP settings move to Phase 3 with invites and notifications,
  and password reset by email with them. In Phase 1b the operator resets a
  forgotten password with `dbtablesketch reset-password` (SV-04.15). How
  email works in Phase 3 is D25.
- Limits (2026-12-12): no per-user or per-instance limit settings in Phase
  1b. One safety bound on the request body, `DBTABLESKETCH_MAX_DIAGRAM_BYTES`
  (default 64 MiB, well above the largest supported diagram), answers 413
  (SV-05.8); it is not a feature limit.

## D7. Diagram storage model

Recommendation: one JSON document per diagram with a versioned schema.
Version history stores
document snapshots. A live document is this JSON plus the batches since it was
written (D26).

Status: decided 2026-11-29: one JSON document per diagram with a versioned
format (`format_version`, upgrade steps on open), exactly as specified in
`06-data-model.md` (UUIDv7 ids, `.dbts.json` files, viewport kept out of
the file); version history stores document snapshots. The real-time part
was decided 2026-12-25 (D26): the JSON document stays what is stored, with no
Yjs document beside it.

## D8. AI provider

Decided 2026-12-24 (owner): a provider trait in the backend with
OpenAI-compatible and Anthropic implementations; the instance admin
configures the endpoint and key. Off by default. Tests use a fake provider.

## D9. Project name

Status: decided 2026-11-29: DBTableSketch.

Availability checked 2026-11-29: free on crates.io, npm and GitHub;
dbtablesketch.com unregistered. Register the domain soon.

| Where | Name |
| --- | --- |
| Product | DBTableSketch |
| Repository | https://github.com/shibbirweb/dbtablesketch |
| Static mode URL | https://shibbirweb.github.io/dbtablesketch/ (custom domain dbtablesketch.com later) |
| Rust crates | `dbtablesketch-core`, `dbtablesketch-server` |
| npm package (frontend) | `dbtablesketch` |
| Docker image | `ghcr.io/shibbirweb/dbtablesketch` |
| Server binary | `dbtablesketch` (optional short alias `dbts`) |

Note: a GitHub Pages project site is served under `/dbtablesketch/`, so the
static build must use that base path (or `/` once the custom domain is set).

## D10. Deployment modes

Decided 2026-11-29: two modes from one frontend codebase.

Static mode
- Hosted on GitHub Pages (or any static host); no backend
- Frontend plus the core crate compiled to WASM
- Single user. The user opens or uploads a file (diagram JSON, SQL, DBML,
  Rails schema), edits it, and presses Save to keep it locally
- Save writes to browser storage (IndexedDB), so the diagram is there on the
  next visit. "Save to file" writes back to the opened file where the
  browser supports the File System Access API (Chrome, Edge), and downloads a
  file elsewhere (Firefox, Safari)
- Linked files (owner, 2026-12-02): in Chrome and Edge a diagram opened
  from or saved to a file stays linked to it (the file handle is kept in
  browser storage), and Save writes the linked file as well as browser
  storage, so the work is on disk and survives cleared browser data. The app
  asks the browser to keep its storage (`navigator.storage.persist()`).
  Firefox and Safari cannot write files from a web page; they keep Save to
  browser storage and Save to file as a download
- Doubles as the public demo and the no-account playground

Server mode
- Self-hosted Rust binary or Docker image, frontend embedded
- Adds accounts, teams, server storage, sharing, real-time, discussions,
  proposals, REST API, MCP

How the frontend supports both
- A storage interface with two implementations: browser storage (static)
  and server API (server). Chosen at build time or detected at startup
- Server-only UI (share dialog, team menus, discussions, API tokens) hidden
  in static mode
- Static build uses hash routes or a `404.html` fallback for GitHub Pages
- Single-threaded WASM only, since GitHub Pages cannot send the headers
  multi-threaded WASM needs

GitHub Pages hosting details (https://shibbirweb.github.io/dbtablesketch/)
- The `.wasm` files ship in the same build folder as the JS and CSS
- Deploy with a GitHub Actions workflow (build Rust to WASM, build the
  Svelte app, upload, deploy-pages). This skips Jekyll; if a branch deploy is
  ever used instead, add a `.nojekyll` file, or Jekyll drops folders that
  start with `_` (such as SvelteKit's `_app`)
- Build with base path `/dbtablesketch/`; load WASM and worker files by
  relative URL (`new URL('./x.wasm', import.meta.url)`) so they work under
  the base path and later under the custom domain
- Load WASM on the page with `WebAssembly.compileStreaming` and post the
  compiled modules to the workers (CR-04 D22), which needs the
  `application/wasm` content type (GitHub Pages sends it, spike #307; the
  first deploy of a real `.wasm` checks it with `curl -I`)
- Content-hashed file names, because Pages caching cannot be configured
- Keep WASM small: build with `[profile.wasm-release]` (inherits
  `release`; `opt-level = "z"` (2 for `dbml.wasm`, which code mode waits for
  after every pause: 51,000 bytes more, more than twice as fast), `lto`, `codegen-units = 1`,
  `panic = "abort"`, `strip`) and no `wasm-opt`, which makes the served
  file 6% to 12% larger (spike #307). GitHub Pages serves `.wasm` as
  `application/wasm` with gzip (about level 9) and Cloudflare in front of
  it keeps that gzip, so sizes and budgets are gzip level 9 (checked
  2026-12-12, spike #307). sqlparser with `std` only (no
  `recursive-protection`, which does not protect WebAssembly);
  `wasm-bindgen` crate and CLI at the same exact version (0.2.130 on
  2026-12-12; CI downloads the CLI's release binary and checks its
  sha256); `targets = ["wasm32-unknown-unknown"]` in
  `rust-toolchain.toml`
- Limits: 100 MB per file, 1 GB per site; our WASM target is about 2 MB

Per-feature mode availability: see `03-feature-scope.md`.

## D11. Rendering and large diagrams

Goal: load diagrams as large as the user's browser allows, while staying
smooth.

Approach (recommended, open)
- Hybrid: Svelte 5 for panels and forms, Svelte Flow for the canvas, Rust
  core in WASM for all heavy logic
- WASM runs in a Web Worker so imports, layout and validation never freeze
  the UI
- WASM is split into four modules (two until 2026-12-23): `core.wasm`
  (model, validation, layout, search, and the export of our own file and
  DBML), `import.wasm` (the SQL and Rails parsers), `dbml.wasm` (the DBML
  parser) and `export.wasm` (every other export the core writes). The first
  split (decided 2026-11-29): `core.wasm` loads at startup; `import.wasm`
  is prefetched in the background right after
  the page loads, so first load is fast and the first import has no delay.
  Confirmed by spike #307 (2026-12-12, branch `spike/wasm-bundle-size`,
  never merged; plan and findings in `archive/wasm-bundle-size/`):
  `import.wasm` is about 530 KB gzip and `core.wasm` an estimated 230 to
  690 KB, so the split keeps 43% to 70% of the WASM off startup for at
  most about 24 KB of duplicated runtime. `import.wasm` is fetched and
  compiled at low priority once the editor is idle (not under
  Save-Data); an import waits for it if it is not there yet. It runs in
  its own instance, so a parser that fails hard (a stack overflow on a
  very long expression, `RangeError`, seen in every WebAssembly build)
  is replaced from the compiled module without touching the document.
  `import.wasm` keeps the SQL and Rails parsers
- The DBML parser is a third module, `dbml.wasm` (decided 2026-12-23, #129;
  before that it was planned in `core.wasm`, spike #308): it fits neither
  budget. The import worker runs it beside `import.wasm`; it is fetched when
  the first DBML text is read, never at startup or at idle, and code mode
  (D15) reads the open diagram's text with it, in the same worker. So a first DBML import
  needs the network. `core.wasm` only recognizes a DBML text. Its budget,
  `dbmlGzipBytes`, is its size on CI plus 5%
- The exports are a fourth module, `export.wasm` (decided 2026-12-24, #964;
  for a day before that `import.wasm` wrote the framework exports, #137):
  SQL, Markdown for AI, Laravel migrations, Laravel Blueprint and AdonisJS
  migrations, and every
  export that comes after them. They are asked for in the export dialog
  alone, while `core.wasm` loads before anything shows and has to keep room
  for what is used there. `core.wasm` keeps our own file and DBML, which
  copying writes too, lists every format and checks each request. The import
  worker runs `export.wasm` beside `import.wasm`, on the open document as
  compact JSON, and makes the instance at the first export. It is fetched at
  idle after `import.wasm`, so exports work offline; under Save-Data it is
  fetched when the export dialog opens. Its budget, `exportGzipBytes`, is its
  size on CI plus 5%
- The full diagram model lives in WASM memory; the UI receives only what is
  on screen, so the model is not duplicated in JS
- Viewport culling: only tables in view are rendered (CV-03)
- Level of detail, three levels: full tables, then name plus key columns,
  then name-only boxes as the user zooms out (about 50% and 25%; tuned in
  SPIKE-01); relationship labels hidden at the lowest level
- Virtualized lists for the table sidebar and search results (`virtua`)
- Imports processed in chunks with progress
- Canvas code behind an interface, so a GPU renderer (WebGL or WebGPU) can
  replace Svelte Flow later for very large diagrams without rewriting the
  rest

Not chosen
- UI written fully in Rust (Leptos, Dioxus, Yew): DOM updates still go
  through JS, so no faster for this UI, and no diagram library like React Flow
- GPU-only UI from day one (egui, wgpu): fastest, but text input, forms,
  accessibility and IME all have to be built by hand

Performance targets (confirmed by SPIKE-01 for the canvas, 2026-11-30)
- 60 fps pan, zoom and drag at 500 tables; usable (30 fps or more) at 2,000
- 1 MB SQL dump imports in under 1 second without blocking the UI
- Auto layout of 200 tables in under 500 ms
- WASM under 2 MB gzip for all four modules together; spike #307 estimated
  760 KB to 1.22 MB (38% to 61%) for `core.wasm` and `import.wasm`. CI budgets in a `wasm` block of
  `performance-budgets.json` (`coreGzipBytes`, `importGzipBytes` and
  `totalGzipBytes` for the two, set from the first real build plus about
  10%; `dbmlGzipBytes` and `exportGzipBytes`, size plus 5%; PF-03.2)

SPIKE-01 results (2026-11-30, branch `spike/svelte-flow-scale`, numbers
and how to reproduce them in its `docs/plans/progress/canvas-spike.md`;
Chrome 158 on a 120 Hz Apple M3, and headless Chromium):
- The canvas targets hold behind the viewport subscription: 500 tables 118
  to 120 fps on pans and 101 on a full zoom sweep; 2,000 tables 111 to 120
  on pans and 73 on the zoom sweep; 5,000 tables 107 to 120 on pans
- Level of detail cut-offs stay at 50% and 25%: each level is clean (no
  task over 50 ms, 113 fps or more) down to its cut-off and starts to fail
  one step below it (full at 40%, keys at 20%); name-only boxes are clean
  down to 15% and fail from 10%
- Open point: below about 12% zoom on big diagrams (1,000 to 2,900
  name-only boxes at 5,000 tables) the canvas drops to 24 to 52 fps with
  130 to 310 ms tasks. Proposed: a fourth way of drawing there, tables as
  plain colored rectangles on one `<canvas>` drawn from the light index
  (like the minimap), with Svelte Flow holding no table nodes (verify; not
  built or measured)
- Frames are main-thread DOM work, so WASM does not change frame rate. The
  temporary TypeScript core's `viewport.set` grows with the square of the
  table count (50 to 340 ms round trips at 5,000 tables); the Rust core
  needs an id map and a spatial index, with a suggested budget of 16 ms
  for `viewport.set` at 5,000 tables (verify once it exists)
- Not yet measured: Firefox and Safari, 60 Hz or older laptops, CI runners,
  and edits arriving during a gesture

Drawing below about 12% zoom (decided 2026-12-10, owner): the spike's
proposal. Below 15% zoom with 500 or more tables in view (measured on
the real canvas, 2026-12-10, `docs/plans/archive/low-zoom-drawing/measurements.md`),
tables are drawn as plain colored rectangles on one `<canvas>` from the
light index (like the minimap), and Svelte Flow holds no table nodes.
The cut-off and the table count are kept in the budgets file (and
`canvas-geometry.ts`); built in #529; diagrams the size of the design preview's
samples never switch, so the preview and the real canvas stay alike.
Criterion PF-01.6.

Status: decided 2026-12-10. The spike confirmed the approach and the
cut-offs, and the owner chose the drawing below about 12% zoom. The
import, layout and bundle targets wait for the Rust core.

## D12. Memory and performance monitor

Decided 2026-11-29 (feature); details decided 2026-12-10 (owner).

An opt-in panel (off by default, turned on in settings) that shows how much
the browser is using, so users know how close they are to their limit.

What it shows and where the numbers come from

| Metric | Source | Browsers |
| --- | --- | --- |
| WASM memory used by the diagram model | `WebAssembly.Memory` buffer size | all |
| JS heap used and heap limit | `performance.memory` (non-standard) | Chromium only |
| Approximate device RAM | `navigator.deviceMemory` (rounded, capped) | Chromium only |
| Local storage used and quota | `navigator.storage.estimate()` | all modern |
| Frame rate while panning and zooming | `requestAnimationFrame` timing | all |
| Diagram size: tables, columns, relationships, rendered nodes | our own counters | all |

Behavior
- Shows "not available in this browser" for metrics the browser does not
  expose (Firefox and Safari have no JS heap API)
- Warns when memory or storage passes a threshold (for example 80% of the
  known limit), and suggests the zoomed-out simple view, collapsing tables
  or saving to file
- Works in both static and server mode
- More precise memory measurement
  (`performance.measureUserAgentSpecificMemory()`) needs cross-origin
  isolation headers, which GitHub Pages cannot send; possible in server mode
  later

Limits to keep in mind
- WASM memory is capped at 4 GB per module with 32-bit WASM; browsers may
  allow less on some devices (verify current limits per browser)

Where it shows and how it warns (owner, 2026-12-10)
- When turned on, the status bar shows a short summary (core memory and
  frame rate); clicking it opens a popover with every metric above. It
  is not a right panel tab or a canvas overlay. The design preview has no
  panel, so it is built on the real editor only.
- Warning: when memory or storage passes 80% of a known limit, the
  status bar summary turns amber, and one toast per session suggests the
  simpler view or Save to file.

Status: decided 2026-12-10

## D13. UI component library (Svelte)

Options
- shadcn-svelte: Svelte port of shadcn/ui, built on Bits UI (accessible
  headless primitives) and Tailwind CSS. Components are copied into our repo,
  so we own the code and only ship what we use. MIT
- Bits UI directly: headless primitives only, we style everything. MIT
- Skeleton: full themed design system on Tailwind. MIT
- Flowbite Svelte: Tailwind component set. MIT

Recommendation: shadcn-svelte + Tailwind CSS + Bits UI, icons from Lucide.
- Lightweight: no large runtime library, unused components are not shipped
- Accessible: keyboard navigation, focus handling and ARIA from Bits UI
- Covers what our inventory needs out of the box: command palette (NV-03)
  via Command; right-click menu (SE-05) via Context Menu; File / Edit menus
  (NV-05) via Menubar; data type picker (CO-03) via Combobox; import, export
  and share dialogs via Dialog; resizable left and right panels via
  Resizable; undo and status notifications via Sonner toasts; tooltips,
  tabs, popovers, dropdowns
- Dark mode through CSS variables, which Svelte Flow theming also uses
- All MIT or ISC, compatible with AGPL-3.0

Still needed beyond the library: color swatches for tables, groups and
notes; the virtualized list library is `virtua` (decided 2026-11-29).

Status: decided 2026-11-29: shadcn-svelte + Tailwind CSS + Bits UI, Lucide
icons.

## D15. Code mode (DBML editor)

Decided 2026-11-29: users can write the schema as DBML in a code editor
with a live diagram beside it, alongside canvas editing.
Built in Phase 2 (confirmed 2026-11-29), after the Phase 1 canvas editor.
Details in `05-code-mode.md`.

Decided (the parser 2026-12-19 by spike #308; the rest 2026-12-19 by
phase-2-criteria part 8, criteria CM-01 to CM-12 in
`acceptance/04-code-mode.md`)
- The core's diagram model is the single source of truth; code and canvas
  are two views of it, synced both ways through a lossless DBML syntax tree
  that keeps comments and formatting
- Code editor: CodeMirror 6 with a Lezer grammar for highlighting (light,
  MIT); not Monaco (heavy). The Lezer grammar is a separate, JavaScript
  side grammar for colors and folding only
- DBML parser: our own lossless parser in `dbtablesketch-core`
  (`crates/dbtablesketch-core/src/dbml/`, next to `write_dbml.rs`), on
  `logos` (lexer) and `rowan` (lossless tree; `cstree` as the fallback),
  all MIT OR Apache-2.0, in `dbml.wasm` (D11); not the `dbml-rs` crate, which
  is a reference only with `@dbml/core` (decided 2026-12-19, spike #308,
  `archive/dbml-rs-spike/findings.md`). `dbml-rs` 1.0.1 parsed 40 of 53
  Phase 2 constructs (no `?` sides, Records, Checks block, index sort
  order, named sticky notes), keeps no comments or whitespace, stops at
  the first error with no tree, its checker is quadratic in refs (2.2 s
  on 2,000 tables in WebAssembly) and panics on a valid file, and it adds
  75 to 102 KB gzip, over `coreGzipBytes`. `logos` and `rowan` add 13 KB
  gzip and build the lossless tokens and tree of 2,000 tables in about
  20 ms in WebAssembly. Layers: a lexer that never fails, a recursive
  descent parser into a `rowan` tree with error recovery at block
  boundaries and trivia attached to their node, a typed AST over the
  tree, the mapping to the model (ids matched by qualified name) with the
  checks as validation rules, and minimal text edits for canvas changes,
  new text written by `write_dbml.rs`. A full re-parse on every pause to
  start with; `rowan` allows re-parsing one block later
- The user's DBML text is part of the document: a top-level `dbml_text`
  (string or null, format version 7, `06-data-model.md`), null until the
  first edit in the code editor and then kept by every change, so
  comments and formatting survive a save and reload. The schema stays the
  source of truth: a `dbml_text` that reads to another schema is written
  again by the writer on open, with a warning (CM-03.7). Compare (VH-05)
  and the schema checks ignore it, as they ignore layout
- Sync timing and safety: the diagram follows the code after a 300 ms
  pause, one `dbml.edit` and one undo step per pause (CM-03.5). Ids are
  matched by qualified name, and an object renamed in place keeps its id
  (CM-03.4). While the code has errors the diagram keeps its last valid
  state and schema commands on the canvas are disabled (CM-04.7, CM-05.5);
  only what the model cannot hold is an error, other problems stay in the
  Issues panel (CM-05.3). A `Project` block's `database_type` is read on
  open and import only, never applied while typing (CM-03.8)
- Budgets: the parser is in `dbml.wasm`, with a budget of its own (D11,
  2026-12-23), so `core.wasm` grows only by what code mode does to the
  document (31,000 bytes, 2026-12-24); CodeMirror and the Lezer grammar are a lazily loaded chunk
  with its own `codeEditor` budget, so the canvas's startup bundle does not
  grow (CM-01.4); a new `dbmlSync` budget times a full re-parse and
  mapping of 2,000 generated tables in Chrome, never above the 300 ms
  pause (CM-03.6)

## D16. Landing page and docs site

Decided 2026-11-29: build a landing page and a docs site, hosted on GitHub
Pages with the static mode app (`/`, `/docs/`, `/app/`). Details in
`07-site.md`.

Decided 2026-11-29: follow the SendMock project's website setup
(`https://github.com/shibbirweb/sendmock`), built with Svelte instead of
React: SvelteKit (`adapter-static`) + mdsvex docs + Pagefind search, Tailwind
CSS v4 + shadcn-svelte, Svelte ports of Magic UI (or in-house) animations on
the landing page, Bun, docs source in `docs/wiki/`, versioned builds (`/`,
`/next/`, `/vX.Y/`), `llms.txt`, Install with AI, Playwright + axe +
Lighthouse tests. Shared Svelte components live in `packages/ui`. The static
mode app is served at `/app/`.

Changed 2026-11-30 (owner): the website uses React and Next.js exactly as
SendMock does, so the landing page and docs look and work like SendMock's:
Next.js static export (`output: "export"`, `trailingSlash: true`, base path
from `NEXT_PUBLIC_BASE_PATH`), Fumadocs (core, MDX, UI) for the docs layout
and its built-in static search (instead of mdsvex and Pagefind), shadcn/ui
and Magic UI components on the landing page, Tailwind CSS v4, Lucide. Still
Bun only (`bun --bun next build`), one `bun.lock`, docs in `docs/wiki/`.
The app stays Svelte (`apps/web`), so `packages/ui` is the app's alone and
the landing page cannot reuse Svelte app pieces directly (a live mini
diagram would be an embedded `/app/` page instead). Reason: the first
SvelteKit website (W9) needed its own docs layout and landing components
rebuilt by hand, while SendMock's already exist and are proven.

Decided 2026-11-30 (owner): the same stack as SendMock, but not its look.
DBTableSketch has its own design taken from its subject, database tables on
a canvas grid: a blueprint palette (blue lines on paper in light mode, on
navy in dark mode), amber for primary keys, graph-paper grid backgrounds,
table cards with typed columns and relationship lines with crow's feet, the
roadmap and project facts shown as data grids and records, SQL lines as
section labels, Space Grotesk for headings, Inter for text and JetBrains
Mono for table and type labels (served from the site through `next/font`,
no requests to Google). No Magic UI components.

Decided 2026-12-03 (owner): user docs are written for the first stable
release (1.0.0), covering every feature then, so users can use the app to
its full potential. The pages live today stay as they are; until 1.0.0,
feature pull requests do not change `docs/wiki/`, since the app keeps
changing and rewriting docs each time costs effort for nothing (WS-03.4).
The changelog is still updated with every user-visible change.

## D17. Architecture and design patterns

Decided 2026-11-29: layered architecture with ports and adapters, as is
standard for Axum (research and sources in `10-architecture.md`): a pure
core crate as the domain, per-feature server modules (routes, handlers,
service, repository trait), infrastructure adapters, `AppState` with
`Arc<dyn Trait>` read through `State`, one `AppError: IntoResponse` edge,
and the folder structure in `10-architecture.md`. Server framework: Axum on
Tokio (D3).

## D18. JavaScript runtime and package manager

Decided 2026-11-29: Bun for everything JavaScript and TypeScript, as in
SendMock.

- Package manager: `bun install`, one `bun.lock`, Bun workspaces
  (`apps/web`, `website`, `packages/*`); no npm, pnpm or yarn lockfiles
- Scripts and tooling: `bun run`, repository scripts written in TypeScript
  and run with Bun (`scripts/roadmap`, `scripts/version.ts`,
  `scripts/acceptance.ts`)
- Tests: `bun test` for scripts and plain TypeScript modules; Vitest for
  Svelte components (it understands `.svelte` files through Vite);
  Playwright for end-to-end tests, all started through `bun run`
- CI installs Bun with `oven-sh/setup-bun`; Node is not required

## D14. Build order

Decided 2026-11-29: build the UI first.

How
1. UI shell: layout, menu bar, left and right panels, toolbar, theme, dark
   mode, shortcuts, command palette
2. Canvas and editor: tables, columns, indexes, relationships, groups, notes,
   selection, undo, on Svelte Flow
3. Temporary core in TypeScript behind the same interface the Rust core will
   use, so the UI is usable before the WASM core exists
4. Rust core crate compiled to WASM, swapped in behind that interface
5. Server mode after static mode works

Rule that keeps step 4 painless: the core interface is async and
message-based from day one (requests in, changes out), exactly as it will be
when the core runs in a Web Worker. UI code never reads or mutates the model
directly.

## D19. Cloud storage in static mode

Decided 2026-12-02 (owner): static mode can also open and save diagrams in
the user's own cloud storage, as opt-in features after the first stable
release (Phase 5, owner 2026-12-02). Until then, Phase 1 covers the same need with linked files (PG-09.5 to
PG-09.8): a linked file inside a folder synced by a cloud provider's
desktop app is uploaded by that app on every Save (the stable docs explain
it, WS-03.4).

What
- The Save as dialog (PG-11, Phase 1, D20) gains the connected cloud
  providers as more places to save
- Providers, each a `StorageAdapter` in a provider registry, never a
  growing `match` (D17): Google Drive (PG-12), OneDrive and SharePoint for
  personal and work accounts (PG-13), Dropbox (PG-14), GitHub (PG-15, a
  file in a repository, saved as a commit)
- A diagram opened from or saved to a provider stays linked to that file,
  like a linked file on disk: Save writes it back, and a file changed
  elsewhere is never overwritten silently
- Opt-in and configurable (PG-16): a provider shows only when the build or
  the instance has its client id, and its scripts load only after the user
  picks it. Static mode still never calls any other server until the user
  connects a provider (PG-10.2). Self-hosters register their own client
  ids; server mode can offer the same providers

How (verify each before building)
- Everything runs in the browser: the user signs in to the provider in a
  popup and the diagram goes straight from the browser to the provider;
  no server of ours sees it or the sign-in token
- Google Drive: Google Identity Services token sign-in and the Google
  Picker, with the `drive.file` scope (only files the app created or the
  user picked); browser tokens last about an hour with no refresh token,
  so a later Save may ask to sign in again (verify)
- OneDrive and SharePoint: a Microsoft app registration, MSAL.js sign-in
  with PKCE and the OneDrive file picker (verify)
- Dropbox: sign-in with PKCE in the browser and Dropbox's chooser (verify)
- GitHub: its sign-in exchanges a code for a token with a secret and no
  CORS, so a static app needs either a small token exchange service or a
  fine-grained personal access token pasted by the user (verify)

Owner setup before building
- A Google Cloud project with an OAuth consent screen, a Microsoft Entra
  app registration (publisher verification), a Dropbox app and a GitHub
  OAuth app, each allowing the app's address (`shibbir.me`)
- Provider review: a privacy policy page on the website and proof of the
  domain; Google and Microsoft may take weeks, so start early (verify)

Sources
- Google Drive API scopes and Google Picker documentation
  (developers.google.com/drive), Microsoft identity platform and OneDrive
  file picker documentation (learn.microsoft.com), Dropbox OAuth guide
  (developers.dropbox.com), GitHub OAuth apps documentation
  (docs.github.com); none checked yet (verify)

## D20. Saving in static mode before the stable release

Decided 2026-12-03 (owner): the stable release offers saving to the
browser and to files on this device through one Save as dialog, with the
features below. Cloud places join the same dialog after the stable release
(D19). Every new window, menu item and status is added to the design
preview first and shown to the owner.

Phase 1, with linked files (PG-08.8, PG-09.5 to PG-09.8)
- Save as dialog (PG-11): file name, format and where (This device as a
  linked file, Browser, or Download where files cannot be written); the
  place used last is selected next time
- Save status in the top bar (PG-11.3): unsaved changes or all saved, and
  where; a click saves, or opens Save as for a diagram never saved
- First visit (PG-11.4): ask where new diagrams are saved, or Decide later
  (kept as a recovery draft); remembered, changeable in settings, and the
  question can be turned off
- Autosave (PG-17): a diagram saved to the browser or a linked file saves
  about a second after editing stops and at least every 20 seconds while
  editing goes on; on by default, switched off in the File menu. It never
  asks for file permission by itself and never overwrites a file changed
  on disk
- Permission on the click (PG-09.9): Save asks for the file's write
  permission first, before serializing, because the browser only shows the
  prompt during the click; the recovery draft stays until the file is
  written
- Reopen the last diagram on start (PG-08.9); Open offers This device and
  Browser, asks this window or a new window when there are unsaved
  changes, and Shift+drop opens a file in a new tab (PG-09.10)

Phase 4b, before 1.0.0
- Install the app (PG-18): a progressive web app with a service worker
  that caches the app, so it starts and works with no network; browser
  storage and linked files keep working offline
- Merge changes made elsewhere (PG-19): when a linked file changed on disk
  or another tab saved the same diagram, the core merges both sets of
  changes object by object and asks only about objects changed on both
  sides, instead of choosing one whole version (PG-09.7 asks today)
- Lock a diagram (DM-12): a Locked setting stored in the file makes it
  read-only for everyone who opens it until unlocked; View > Read-only
  makes only this tab read-only; a lock icon next to the save status turns
  either off
- Editable images (EX-13): PNG export can carry the `.dbts.json` text in a
  PNG text chunk and SVG export in a metadata element ("Include the
  diagram", on by default for these formats); opening or dropping such an
  image opens the diagram, and a plain image is refused with a message
- Diagram HTML file (EX-14): a small HTML file holding the diagram that
  opens `/app/` with it when double-clicked, for sharing without an
  account
- Version history for static mode stays with VH (Phase 2)


## D21. Sharing links and embeds

Decided 2026-12-19 (phase-2-criteria part 5), server mode only; static
mode shares a snapshot link (PG-07). Criteria: SH-01 to SH-04 in
`acceptance/05-sharing-teams.md`.

- A public diagram is read through a share id, never through its diagram
  id: the shared view is `/s/<share id>` (docs at `/s/<share id>/docs`),
  the embed `/embed/<share id>` (and `/embed/<share id>/docs`), and the
  API `GET /api/shared/{share_id}`. `/d/<id>` and `/api/diagrams/` keep
  their guards exactly (SV-04.14, SV-06.6), so making a diagram public
  opens nothing else
- The share id is 16 random bytes as 22 URL-safe characters (not a
  UUIDv7, whose first half is a timestamp). Making a diagram private drops
  it; making it public again, or New link, gives a new one, so old links
  and embeds stop working. A wrong, old or malformed share id answers the
  same 404
- Embeds and the shared view pick up saves by asking
  `GET /api/shared/{share_id}` every 30 seconds while visible and at once
  when shown again, with `If-None-Match`, answered 304 while unchanged.
  Live updates without a save come with real-time (RT-01, Phase 3)
- Framing: `/embed/` pages send `Content-Security-Policy: frame-ancestors *`
  and no `X-Frame-Options`, so any site can embed them; every other page
  sends `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`, so the
  editor, the shared view and sign-in cannot be framed by another site.
  The embed makes no request that needs a session
- Shared pages and answers send `X-Robots-Tag: noindex`: anyone with the
  link can view, but search engines do not list it
- README and pull request images: the server draws nothing, so the editor
  writes a PNG of the whole diagram (EX-07's writer) when a public diagram
  is saved and uploads it; the server serves it at
  `/api/shared/<share id>/image.png`. PNG, not SVG, because an uploaded
  SVG opened from our origin could run script

## D22. Playground and snapshot links

Decided 2026-12-19 (phase-2-criteria part 6). Criteria: PG-01 to PG-07 in
`acceptance/02-diagrams-and-storage.md`. Static mode is the playground
already (Phase 1); Phase 2 adds it to server mode and adds links.

- Server mode serves the static build's diagram list and editor at
  `/draw` and `/draw/d/<id>` without signing in (a new exception to
  SV-04.14). Its diagrams live in browser storage and save as static mode
  saves (PG-11, PG-17); nothing goes to the server unless the user shares
  a snapshot or saves to an account
- Instance settings, each with its limit off by default: `playground_open`
  (on), `playground_table_cap` (none) and `snapshot_expiry` (off). The
  signed-out pages read `GET /api/playground` (`open`, `table_cap`), a new
  endpoint, so `GET /api/instance/public` keeps SV-05.7's answer
- The table cap is checked in the browser on every action that adds
  tables and on the server when a snapshot is made (`422 table_cap`); the
  playground never saves to the server, so the browser check is the one
  that matters there
- Save to account (PG-03) sends the browser diagram to `POST
  /api/diagrams` under its own id (a new id on 409), then removes it from
  browser storage. Choosing a team waits for teams (Phase 3, DM-06)
- Links (PG-04): `#ddl=`, `#dbml=`, `#gh=` and `#patch=`, with `?driver=`,
  read in the browser; the hash is removed once read, so a reload opens no
  second diagram. A link always opens a new diagram: a browser diagram not
  saved yet in static mode and on `/draw`, a draft on a server's `/` for a
  signed-in user (created on the server by its first Save), and on `/draw`
  for a signed-out one
- `#patch=` holds `{ "ops": [...] }`, the core's own `apply` operations
  (`09-core-interface.md`), with ids chosen by the link; the core replaces
  them with new ids and keeps the references, and tables without a
  position are laid out. No second patch language: the published contract
  (AL-03, Phase 4) describes this one
- Snapshot links (PG-07) share a frozen copy. Static mode:
  `#snapshot=<data>`, the `.dbts.json` compressed with `deflate-raw`
  (the browser's `CompressionStream`) in base64url, up to 64000
  characters; a larger diagram is sent as a file (Save as > Download).
  The limit keeps links inside what browsers take (looked up 2026-12-25:
  Safari stops at about 80,000 characters, Firefox shows addresses up to
  65,536 and Chrome opens about 2 MB; chat apps vary (verify)). Server mode: `POST /api/snapshots`
  without a session stores the document under a snapshot id (16 random
  bytes, 22 URL-safe characters, as D21's share id) and the link is
  `/snapshot/<snapshot id>`, a read-only view with Open a copy. A snapshot
  never changes; `noindex` and not frameable, as D21's shared pages
- Anonymous snapshots are guarded by the core reading the document
  (`422 invalid_document`), SV-05.8's body limit and 30 snapshots an hour
  per client address (`429`, SV-04.12's address). With `snapshot_expiry`
  on, a snapshot never opened expires after 30 days and each opening moves
  its expiry to a year later; an expired one answers 410 and its document
  is deleted. Expiry dates are stored from the start, so turning the
  setting on applies to old snapshots too
- With an account, the live link is SH-02.3's `/s/<share id>`; the editor
  on `/d/<id>` has no snapshot link

## D23. Version history

Decided 2026-12-19 (phase-2-criteria part 7). Criteria: VH-01 to VH-06 and
VH-08 in `acceptance/02-diagrams-and-storage.md`, NV-04 and NV-08 in
`acceptance/01-canvas-editor.md`.

- A version is a named copy of a saved document with an optional note
  (name 1 to 100 characters, note up to 2000), a UUIDv7 `version_id` and
  the time it was tagged; server mode adds the revision it was tagged from
  and its author. It is never pruned and never changed: saving and
  autosave leave it alone, and only Delete version or deleting the diagram
  removes it. SV-06's revisions are a separate thing the user never sees
- Static mode, and the playground on `/draw`, keep versions in browser
  storage beside the diagram; files, downloads and snapshot links carry
  the current diagram only. Server mode keeps them on the server:
  `POST`, `GET` (list, then one document) and `DELETE` under
  `/api/diagrams/{diagram_id}/versions`. Tagging saves first, then the
  server copies its own stored document of that revision, so no second
  document is uploaded
- Tagging lives in File > Tag a version, the History panel and the
  command palette: the app has no Save dropdown (the save status is a
  button, PG-11.3), so the inventory's "Save dropdown" is reworded
- A version opens read-only at `/d/<id>/versions/<version id>` in a new
  tab, with no tab lock. Restore replaces the open document as one undo
  step and saves at once (a new revision in server mode); its dialog
  offers to tag the current diagram first ("Before restoring <name>"), on
  by default, so a restore never loses work. Stored versions are read
  through the format's upgrade steps and never rewritten
- Compare uses the core's `diff` (`09-core-interface.md`): objects match
  by id, so a rename is a change; layout alone (position, size, color,
  collapsed) is not a change. Compare mode draws it on the canvas (VH-05)
  and as a two-column list (VH-08) from the same result
- A public diagram's versions are read through the share id (D21):
  `/api/shared/{share_id}/versions` gives names and dates only, never
  notes, authors or revisions
- The right panel holds Issues and History as tabs, one at a time;
  Discussions, Proposals and AI chat join it in Phases 3 and 4 (NV-04).
  NV-08 in Phase 2 is switching between diagrams (File > Switch diagram
  and the command palette); its help docs search waits for the user docs
  of 1.0.0 (Phase 4b)

## D24. Teams and access

Decided 2026-12-25 (phase-3-criteria part 1), server mode only. Criteria:
TM-01 to TM-07 and SH-05 in `acceptance/05-sharing-teams.md`, DM-02 and
DM-06 in `acceptance/02-diagrams-and-storage.md`, SV-10 in
`acceptance/07-platform.md`. The tables are in `06-data-model.md`.

**Where a diagram lives.** A diagram is in exactly one place: one person's
own diagrams (Personal) or one team. A personal diagram belongs to that
person; a team's diagram belongs to the team, and its creator is only a
name on it, so it stays when they leave.

**Levels.** A person has one level on a diagram: none, view, comment, edit
or admin, each including the ones before it. It is the highest one that any
of these gives:

| Source | Level |
| --- | --- |
| Being the owner of a personal diagram | admin |
| Being an owner or admin of the diagram's team | admin |
| A grant to a user group the person is in (TM-05) | view, comment, edit or admin |
| A direct grant to a team member (TM-04), also the one its creator gets | view, comment, edit or admin |
| A guest's grant (TM-06) | view or comment |
| The instance admin role, a public link, or a team membership by itself | none |

- The highest wins, and nothing takes a level away, so there is no "deny".
  Reason: one rule a person can work out by reading the list, where the
  order of the entries never matters
- A public link gives no level: it opens the shared view under the share id
  (D21) and nothing under the diagram id
- The instance admin manages accounts (SV-10) and gets no access to
  anybody's diagrams or teams by it. Reason: whoever runs the server can
  read its database, but the app should not make reading other people's
  work a click

**The rights matrix, diagrams.** "404" is `not_found`, the same body as an
id that does not exist; "403" is `forbidden`. A person who may not know the
diagram exists gets 404, one who can open it but not do this gets 403.
Without a session every row answers 401 (SV-04.14). Phase 3 adds these to
what SV-04.14 lets through signed out: the pages `/invite`,
`/forgot-password`, `/reset-password`, `/confirm-email`, `/unsubscribe`,
`/embed/d/<diagram id>` and `/connect-embed` with the requests they make to
show their link or use it, the sign-in at the provider (`/api/auth/oidc/`),
and `/api/embedded-diagrams/` with its own token (SH-05.5).

| Row | Action | none | view | comment | edit | admin |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | Open the diagram, its docs, thumbnail and versions; star it; export it; copy it into a place of one's own; read its discussions and mark them as read; connect to it live (RT-04.1); get a token for its private embed (SH-05.4); as a guest, leave it (TM-06.4; anybody else 403) | 404 | yes | yes | yes | yes |
| A2 | Start a thread, reply, resolve and reopen, attach a thread elsewhere, change and delete one's own messages, see who can be mentioned (DS-06, D27) | 404 | 403 | yes | yes | yes |
| A3 | Save, by `PUT` or as a live batch (RT-04.2), rename, restore a version, tag one and delete one's own, upload the thumbnail and the share image, put it in a folder, delete anybody's thread or message (DS-06) | 404 | 403 | 403 | yes | yes |
| A4 | Read and change who has access, invite guests, public or private, new link, delete another person's version, move a personal diagram to a team, delete the diagram | 404 | 403 | 403 | 403 | yes |
| A5 | Move a team's diagram out of the team | 404 | 403 | 403 | 403 | only an owner or admin of the team, else 403 |

**The rights matrix, teams.** There are three roles. The inventory's two
kinds of admin differ only in billing, which this app does not have. A
guest is not in the team and counts as "not a member" in every row.

| Row | Action | not a member | member | admin | owner |
| --- | --- | --- | --- | --- | --- |
| B1 | See the team, its members, groups and folders | 404 | yes | yes | yes |
| B2 | Create diagrams in the team; create, rename and delete folders | 404 | yes | yes | yes |
| B3 | Leave the team | 404 | yes | yes | yes, except the last owner (409 `last_owner`) |
| B4 | Have the level admin on every diagram of the team | no | no | yes | yes |
| B5 | Rename the team; invite, and revoke invitations; remove members; change a role between member and admin; manage user groups; choose the provider's values that belong to the team (TM-10.1); read and export the team's audit log (SV-12.5) | 404 | 403 | yes | yes |
| B6 | Make or unmake an owner, remove an owner, delete the team | 404 | 403 | 403 | yes |

**The rights matrix, instance.**

| Row | Action | signed-in user | instance admin |
| --- | --- | --- | --- |
| C1 | Create a team | yes | yes |
| C2 | List, invite, suspend and delete accounts, give and take the admin role (SV-10), change instance settings (SV-05), email (SV-11) and the provider (TM-08) included, read and export the instance's audit log (SV-12.5) | 403 | yes |

- Every team starts with a user group **Everyone** that always holds all
  its members and gives edit on each new diagram. Reason: a new team can
  work together at once, and a team that wants less lowers one setting
- Default levels are copied to a diagram as grants when it is created or
  moved into the team. Changing a default later changes no existing diagram.
  Reason: a setting never opens old diagrams to people by surprise
- **Invitations are links.** An invitation to a team or a diagram names an
  email and gives a link the inviter can copy, so a server without email is
  fully usable (D3 of the phase-3-criteria plan); part 2's email sends the
  same link. The link holds 32 random bytes after a `#`, so no server or
  proxy log sees them; the server stores only the hash. It works once, for
  7 days, only for an account with that email, and only while the person who
  made it could still make it, so a removed admin keeps no way back in
- The app never offers an invitation because an account's email matches it:
  sign-up does not prove that an email is one's own, so only the link
  counts. For the same reason inviting answers the same whether or not the
  email has an account
- **Sign-up through an invitation** works while public sign-up is closed
  (SV-05.6), since an invited person is no stranger. The instance setting
  `invitations_create_accounts` (on by default) turns it off; then only the
  instance admin's invitations (SV-10) make accounts
- **Guests** are people with a grant on one diagram who are not in its team.
  They get view or comment, never more. Everybody invited to a personal
  diagram is a guest, so editing together takes a team; teams are free and
  unlimited. Reason: one rule for who may change a team's work
- **Leaving or being removed** ends every right the membership gave, direct
  grants included, and the invitations that person made stop working. The
  diagrams they created stay in the team
- **Moving a diagram** to another place drops its grants, guests, pending
  invitations and folder, and it then gets what a new diagram there gets.
  Its id, versions and public link stay. Taking one out of a team needs a
  team owner or admin (A5). Reason: what is made in a team is the team's
- **Deleting a team** deletes its diagrams, in one transaction, after its
  name is typed. **Deleting an account** deletes the teams where that person
  is alone; a team with other members and no other owner refuses it with 409
  `last_owner` until somebody else is an owner. This replaces the
  inventory's "deletes owned teams", which would delete other people's work
- Folders are one level deep, belong to a place and give no rights; deleting
  one leaves its diagrams in the place without a folder
- Existing diagrams stay personal after the upgrade, so nobody gains access
  by it
- **Private embeds** (SH-05, moved here from Phase 5, since they need only
  these levels) are a page of their own, `/embed/d/<diagram id>`. The
  session cookie is `SameSite=Lax` (SV-04.4), which a browser does not send
  for a page inside another site's frame, and it stays that way: a
  `SameSite=None` cookie would weaken every other page, and browsers
  increasingly block or partition such cookies anyway. Instead the frame
  opens a small window on the instance (`/connect-embed`, which no site may
  frame), where the cookie works; that window hands the frame a token that
  only reads this one diagram, for 8 hours, and ends with the session it
  came from

Sources (read 2026-12-25)
- `Set-Cookie`, `SameSite`: cross-site, `Lax` is sent only with top-level
  navigations, "navigations inside `<iframe>` elements" excluded
  (developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
- Storage Access API: gives a frame its unpartitioned third-party cookies
  after a prompt, with rules that differ by browser
  (developer.mozilla.org/en-US/docs/Web/API/Storage_Access_API)
- `window.opener` is lost when the opened page sends a
  `Cross-Origin-Opener-Policy` that puts it in another group
  (developer.mozilla.org/en-US/docs/Web/API/Window/open); the server sends
  none today. That a window opened from a cross-site frame keeps its opener
  in Firefox and Safari too: (verify), SH-05.3's test proves it for the
  browsers CI runs

## D25. Email, single sign-on and the audit log

Decided 2026-12-25 (phase-3-criteria part 2), server mode only. Criteria:
SV-11 and SV-12 in `acceptance/07-platform.md`, TM-08 to TM-10 in
`acceptance/05-sharing-teams.md`, AC-05 and AC-06 in
`acceptance/02-diagrams-and-storage.md`. Email and single sign-on are off on
a new instance, and a server with neither works as before.

**Secrets of the instance**
- The SMTP password and the provider's client secret come from the
  environment or from the admin's page. One set by the environment wins and
  is read-only on the page. No answer or log line ever holds one
- Set on the page, a secret is stored encrypted (an AEAD cipher; the crate is
  chosen in SV-11) with the instance key: `DBTABLESKETCH_SECRET_KEY`, else
  the file `secret.key` that the server makes in the data folder, readable
  only by its user. Reason: a database backup alone then gives no secret
  away. Whoever has the data folder has both. The AI provider's key (D8,
  Phase 4) can be kept the same way

**Email**
- `lettre` sends over SMTP, with rustls as the update check already uses it
  (its `ring` backend is marked deprecated; which one to build with: (verify)
  in SV-11).
  There is no other way to send, so every mail service with an SMTP address
  works
- Links in mails start with `DBTABLESKETCH_PUBLIC_URL`, never with the
  request's `Host`, so email cannot be turned on without it
- Mails wait in a bounded queue in memory, not in a table. Reason: an
  invitation or reset mail holds a token of which the database keeps only
  the hash (D24), and a table of waiting mails would hold it in the open. A
  restart can lose a waiting mail; the person asks again
- **Confirmed addresses.** Sign-up proves nothing about an email (D24), so an
  account has `email_confirmed_at`, set by a link the person opens while
  signed in to that same account, by a password reset, or by a provider that
  says `email_verified`. An invitation confirms nothing, since its link can
  also be copied. Notifications, which name diagrams and people, go only to
  confirmed addresses
- **Password reset** goes to the account's address, confirmed or not. Reason:
  every account made before email was set up is unconfirmed, and the people
  who forgot their password cannot sign in to confirm. The risk, a mistyped
  address whose real owner asks for a reset, is accepted and noted here.
  `dbtablesketch reset-password` (SV-04.15) stays for servers without email
- **Notifications** start with two kinds, access given to a diagram and an
  invitation accepted. Discussions add a mention and an answer (DS-09, D27). Each person turns each
  kind off, in the settings or from the mail itself. Notices about the
  account's own security are not a choice

**Single sign-on**
- OpenID Connect through the `openidconnect` crate: the authorization code
  flow with PKCE (`S256`), `state` and `nonce`. One provider per instance,
  which also rules out mix-up attacks between providers. The redirect back
  is a top-level `GET`, so `SameSite=Lax` stays
- **An identity is the issuer plus the subject**, never the email. The
  standard forbids using the email as an identifier, and some providers let
  a person set it freely. An account gets an identity in two ways only: the
  account is made by that sign-in, or its owner connects it while signed in
  and with the password. An identity whose email belongs to an existing
  account gets nothing, and the page does not say why
- **Who may join**: by default nobody new, as with sign-up (SV-05.5); only
  connected accounts and people with an invitation. The admin can let
  sign-ins make accounts, and can require a claim with a value from everyone,
  at every sign-in. Reason: with a public provider "everyone it knows" is the
  whole world
- **When the provider takes a person away** the server is not told. So a
  session that came from the provider ends after 24 hours however much it is
  used (the admin can set 1 to 720), and the next sign-in asks the provider
  again. Suspending (SV-10.3) stays the way to end access at once
- The admin can turn password sign-in off. Instance admins always keep it, so
  a broken provider locks nobody out for good. After a change of provider,
  `dbtablesketch reset-password` gives an account without a password one
- Sign out ends the session here and then offers to sign out at the provider,
  rather than doing it unasked: that session belongs to other apps too
- **Teams from a claim** are chosen by the team, not by the instance admin.
  Reason: an admin who could map a claim to any team could map themself into
  it, and D24 gives the instance admin no access to teams. The admin only
  names the claim. The provider adds and removes only the memberships it
  made; it never makes an owner, so a team keeps its owner (TM-02.4)

**SAML is not in this milestone.** Reasons:
- `samael`, the most used Rust library for it, came out as 0.1.0 on
  2026-12-21, a new pure-Rust version with crates of its own for signatures,
  four days old when this was decided. `saml-rs` is MPL-2.0 and younger
- What goes wrong in SAML is the XML signature, and there it means signing in
  as anybody. An established OpenID Connect provider written in Go marks its
  own SAML connector as unmaintained and "likely vulnerable to
  authentication bypass vulnerabilities"
- SAML answers with a `POST` from another site, which the `Lax` cookie does
  not go along with, so it needs a second way to tie the answer to the
  browser
- In its place: an organization that has only SAML puts an identity broker in
  front that speaks SAML to its provider and OpenID Connect to this server.
  Keycloak does so and can be self-hosted (Apache-2.0)
- Looked at again after 1.0.0, when the library has a record

**The audit log**
- Records who did what for the rows A4, A5, B5, B6 and C2 of D24, and for
  accounts (sign-in, password, email, identities). It never records what is
  in a diagram
- Two readers: the instance admin reads the instance's events, a team's
  owners and admins read the team's. The instance admin sees no team's
  events, as they would name its diagrams and people. Changes to a personal
  diagram are not recorded, since only its owner can make them
- Written in the transaction of the change itself, so there is no change
  without its event; no request changes or deletes one
- Kept 365 days by default (30 to 3650). People are stored by id and named
  when read, so deleting an account takes its name out of the log too

Sources (read 2026-12-25)
- OpenID Connect Core 1.0, section 5.7: issuer and subject together are the
  only stable identifier; `email` "MUST NOT be used as unique identifiers"
  (openid.net/specs/openid-connect-core-1_0.html)
- Microsoft: never use `email` for authorization, tenant administrators and
  sometimes users control it
  (learn.microsoft.com/en-us/entra/identity-platform/claims-validation); past
  200 groups a JWT has no `groups` claim but names it in `_claim_names`
  (.../access-token-claims-reference)
- RFC 9700: PKCE with `S256`, and mix-up attacks (section 4.4)
- OpenID Connect RP-Initiated Logout 1.0: `end_session_endpoint`,
  `client_id`, `post_logout_redirect_uri`. Without `id_token_hint` a provider
  may ask the person first
- OWASP Forgot Password Cheat Sheet: the same answer in the same time,
  single-use tokens stored securely, no `Host` header in links, no automatic
  sign-in, a mail after the change
- RFC 8058: one-click unsubscribe needs an HTTPS link, a `POST` without
  cookies, and a DKIM signature, which the mail service adds, not this server
- crates.io: `openidconnect` 4.1.0 (MIT), `lettre` 0.11.26 (MIT), `samael`
  0.1.0 (MIT), `saml-rs` 0.11.0 (MPL-2.0)
- The SAML connector warning: dexidp.io/docs/connectors/saml/
- Keycloak's Server Administration Guide, SAML v2.0 Identity Providers.
  Its container in CI, start time and memory: (verify) in TM-08

## D26. Real-time editing

Decided 2026-12-25 (phase-3-criteria part 3), server mode only. Criteria:
RT-01, RT-02 and RT-04 to RT-07 in `acceptance/05-sharing-teams.md`.
Messages: `09-core-interface.md`, Live editing. This replaces the Yjs
recommendation of D3 and D7.

**How changes meet: operations in the server's order.** Every change is sent
to the server as the batch of operations the core already has. The server
gives each diagram one order, runs each batch with the same core and sends it
to everybody, who run it too. The other way was a Yjs document (`yrs`) from
which the core is built.

| | Operations in one order (chosen) | A Yjs document |
| --- | --- | --- |
| Rules of the model (one primary key, no relationship to a missing column, an enum in use) | the server's core refuses the batch that breaks one, as `apply` does today | a merge knows no rules: two good changes can meet in a broken document, which every client then has to repair in the same way |
| Existing code | all operations stay as they are | every operation is written again on Yjs types, or the two are kept equal |
| Code mode | one reader on the server keeps text and schema saying the same | text and schema merge apart from each other and can disagree |
| Undo of one's own steps | has to be built (below) | `UndoManager` does it by origin |
| Offline | the waiting batches run again on return; some can be refused | merges after any time |
| Rights | the server sees each operation and refuses it | an update is a binary change of the document, to be opened before it can be judged |
| Size | nothing new in `core.wasm` | `ywasm` is 344 KB gzip with its JavaScript bindings; `core.wasm` is at 362 KB of its 400 KB budget, in static mode too |

Editing without any server for days is what Yjs is best at, and this app does
not need it: static mode has one person, and server mode has a server.

**The order**
- A batch raises the diagram's `revision` by one and is stored before anybody
  is told, so a change that shows as saved survives a crash
- The person who makes a change sees it at once. When somebody else's batch
  comes in first, their core takes its waiting batches back, runs the other
  one and runs its own again. The undo steps of today do that, since the
  waiting batches are always the newest
- What a run makes by itself travels with the batch: the ids the core made
  and `updated_at`. So every copy is equal byte for byte
- In a live batch a list position past the end means the end, since somebody
  may have deleted a row meanwhile

**Conflicts.** "At the same moment" means that the second person had not
received the first one's batch when they made theirs, whether for
milliseconds or for an hour offline.

| Two people | Outcome | Who is told |
| --- | --- | --- |
| change different objects, or different fields of one | both stay | nobody needs to be |
| change the same field at the same moment | the one that reaches the server last stays | both, with the two values |
| move or shape the same thing at the same moment | the last stays | nobody: it is on the screen, and Undo works |
| one deletes, the other changes it after | the change is refused | the one who changed it, with who deleted it |
| one changes, the other deletes it at the same moment | it is deleted with the change; undoing the delete brings back both | both |
| add rows or objects at the same place | both stay, in the server's order | nobody needs to be |
| make changes that break a rule together | the second is refused with the core's message | the second |
| give two tables one name | both stay, and Issues names them | everybody, in Issues |
| one restores a version, the other goes on | the restored document, with a version tagged just before it; later changes run on it or are refused | everybody |
| type code that no longer fits | the code stays with the person who typed it, with its errors | that person |

**Undo is one's own.** Each tab undoes only its own steps, as a new batch in
the order:
- A field goes back only while it still has the value the step gave it. What
  somebody else set since stays
- It never takes away what somebody else made: undoing "Add table" is refused
  once another person has changed that table or added to it
- A step that changes the whole diagram (Restore, an import, a dialect
  change) goes back whole or not at all
- Today's undo steps are functions that hold list positions and work only
  newest first. The recorder therefore keeps each change as data: the id, the
  field, the value before and after. One recorder serves static mode too,
  where nothing changes for the person

**Code mode**
- The server keeps the DBML text and reads it natively with the reader that
  `dbml.wasm` has. A canvas change becomes edits of the text there, and typed
  code becomes a change of the schema, each in one batch
- **The shared text always reads without errors and says what the diagram
  has.** Code with errors stays in the editor of the person typing until it
  reads, so half a table in one person's code never stops another from
  drawing (CM-04.7 holds for the person with the errors only). The price:
  others see code when it is right, not letter by letter
- That unshared code is kept in the browser as a recovery draft (PG-08.3),
  since the server does not have it
- A diagram saved with broken code before live editing keeps it: everybody
  sees its errors until somebody sends code without them

**One way to save.** Every diagram on a server is live for everybody who can
open it, also for one person alone, so there is no switch in the middle of
the work when a second one comes:
- Changes are saved as they are made. The autosave setting (DM-03.4) has no
  effect there and says so; it stays for static mode. Trying something out
  without saving is Make a copy, or a tagged version to go back to
- Save stays, and the save status says what is not at the server yet
- Without a WebSocket (some proxies block it) the editor saves as it did
  before (SV-06), with its revision check, and says that live editing is not
  available. A save by `PUT` takes its place in the same order, so nothing is
  overwritten
- The shared view and the embeds, private ones too, have no live connection
  and keep their check every 30 seconds (SH-03.6). As changes are saved as
  they are made, that check now shows them. Reason: a public page can have
  any number of readers

**Connection**
- One WebSocket per open tab, `GET /api/diagrams/{diagram_id}/live`, through
  axum's `ws` feature. The browser sends the session cookie from any site, so
  the handshake checks `Origin`, which SV-04.13 does only for writes
- Joining reads the document with `GET`, which is compressed, then asks the
  socket for what came after that revision. Reason: the socket's library has
  no compression
- The level is asked for each batch. Whoever only receives is told at once
  when a grant, a suspension or a session ends in this process, and every
  connection is checked again every 30 seconds for what happened elsewhere
- **Batches are kept for 24 hours.** Whoever comes back within that time gets
  what they missed and sends what they made. After it, the editor offers
  Reload or Save as a copy (SV-06.10) instead of putting day-old changes over
  newer ones
- **An instance is one server process.** Two on one PostgreSQL database, as
  in a rolling update, stay correct, since the table takes each revision
  once, but their people see each other's changes late. Spreading over
  several servers is not in this milestone

**What goes over the wire** (measured 2026-12-25 on made-up messages and the
generated test diagrams, which compress better than real ones):

| What | Size |
| --- | --- |
| Moving a table, renaming a column | about 215 bytes |
| Adding a column | about 340 bytes |
| A cursor with a selection | about 105 bytes, at most 10 a second |
| Joining 50, 500, 2,000 tables | 84 KB, 840 KB, 3.4 MB; with gzip 3, 24, 87 KB |

By the estimate in `06-data-model.md` (about 10 times smaller) a real diagram
of 2,000 tables is about 340 KB to join.

**Presence.** Cursors, selections and who is here are sent on and never
stored. Everybody with a level is seen, viewers too: nobody watches unseen.
Names only, never emails, as a guest sees them as well (TM-06.3).

Sources (read 2026-12-25)
- crates.io: `yrs` 0.28.2 (MIT). npm: `ywasm` 0.28.2 (MIT), its module
  measured with gzip at level 9. docs.yjs.dev, Y.UndoManager:
  `trackedOrigins`
- A design tool's published account of its live editing (not named
  here, by our writing rules): the server is the authority, the last value per
  object and property stays, undo never overwrites others, no CRDT
- CodeMirror's collaborative editing example: an authority that orders text
  changes and moves late ones behind the others
  (codemirror.net/examples/collab/)
- RFC 6455: `Origin` (10.2), close codes 1001, 1009 and 4000 to 4999 (7.4)
- OWASP WebSocket Security Cheat Sheet: check `Origin` on every handshake,
  close connections when the session ends, limit sizes and rates
- docs.rs, axum 0.8.9 `WebSocketUpgrade`: 64 MB a message, 16 MB a frame by
  default. `tungstenite`'s README: no support for permessage-deflate
- nginx.org, WebSocket proxying: needs the `Upgrade` headers and closes after
  60 seconds without data by default
- To measure when building: (verify) the time and memory of a live diagram of
  2,000 tables on the server (RT-01.9, RT-06.8)

## D27. Discussions

Decided 2026-12-25 (phase-3-criteria part 4), server mode only. Criteria:
DS-01 to DS-10 and RT-03 in `acceptance/05-sharing-teams.md`. The tables are
in `06-data-model.md`, the messages in `09-core-interface.md`.

**Beside the document, never in it.** Threads are rows of the server's
database. Writing one is no change of the diagram: no revision, no new
`updated_at`, no undo step, no batch. So an export, a file, a copy, a version,
a thumbnail and the shared view hold none by their nature, not because
something filters them out.

**Where a thread hangs**
- On a table, a group, a sticky note or the whole diagram, by the object's
  id. Columns and relationships come later (Phase 5)
- "Deleted" is worked out from the document each time and not stored. So an
  undo, a redo, a restored version and a save by `PUT` all bring the thread's
  object back without any code of their own. Only the object's last name is
  stored, in the transaction that removes it, for the "Deleted table users"
  chip

**Who may do what** is rows A1 to A3 of D24, now with the smaller actions:
- view reads, and marks as read
- comment starts, replies, resolves, reopens and attaches a thread elsewhere,
  and changes or deletes its own messages. Reason: whoever may resolve a
  discussion may also say what it is about
- edit deletes anybody's message or thread, but nobody changes what somebody
  else wrote
- A thread goes with its last message. Its starter can delete the whole
  thread only while nobody else has written in it
- Deleting is final and takes the text out of the database. What an account
  wrote stays when it is deleted, as "Deleted account", since the answers
  around it would make no sense without it
- When a diagram moves to another place its threads go with it, as its
  versions do, and the dialog says so, because other people can then read
  them

**What a public visitor can learn: nothing.** The answers under the share id,
the embeds' (private ones too) and their headers are the same bytes before and
after somebody starts a thread. This holds also for a signed-in person who
could read the threads in the editor. Reason: one page that is the same for
everybody can be tested whole

**Unread** is per person: a message by somebody else, newer than what the
person has seen of that thread. The first time a person opens a diagram
everything already there counts as read, except messages that mention them.
Reason: a new member is not greeted by a year of unread threads

**Mentions** name an account by its id, so the name shown follows a rename.
The people offered are those who can open the diagram. A guest is offered
only people who have written in its discussions, since a guest never gets a
list of the team (TM-06.3). A refused id answers the same whether the account
exists or not.

**Mails** (D25, AC-06) get two kinds, both on by default: a mention, and an
answer in a thread the person takes part in (started, wrote in or was
mentioned in). The owner of a personal diagram takes part in every thread of
it, as a guest's question would otherwise reach nobody.
- **A mail holds no text of the message**, only who, which diagram and a
  link. Reason: a mail stays readable after the access ended or the message
  was deleted, and a message often says more about the schema than a name
- It waits two minutes and is not sent when the person has read the message
  by then, or when it was deleted. After an answer's mail no other goes out
  for that thread until the person has read it. A mention always mails.
  Reason: people who are live in the diagram need no mail, and a busy thread
  must not fill an inbox

**Text** is what was typed, with a small part of Markdown: bold, italic,
code, code blocks, quotes, lists and links.
- It is stored as typed and checked where it is shown: the parser gives a
  tree, and the app makes its own elements from the node types it knows.
  Everything else, HTML and images included, is shown as the characters
  typed. Nothing goes through `{@html}`, so there is no sanitizer to keep up
  to date
- An image would load from another server and tell it who reads the thread
- Links are only `http`, `https` and `mailto`
- The parser is `mdast-util-from-markdown`, already here for the tests. It is
  23.7 KB gzip, measured 2026-12-25, loaded with the Discussions panel only

**Live** (RT-03): messages are written over REST and told over the socket of
D26 after they are stored. They are not in the kept batches, so each diagram
counts its discussion events, and a browser that sees a gap in the count reads
again.

Sources (read 2026-12-25)
- `mdast-util-from-markdown` 2.1.0 and `micromark` 4.0.3 (both MIT, npm); the
  readme's Security section: unsafe when turned into HTML without a
  sanitizer, which is why no HTML is made from it
- svelte.dev/docs/svelte/@html: never render unsanitized content
- OWASP Cross Site Scripting Prevention Cheat Sheet: URL values need a check
  of their own, a framework's escaping does not cover `javascript:`
- Bare addresses as links need `micromark-extension-gfm-autolink-literal` or
  a small rule of our own: license and size (verify) in DS-10
