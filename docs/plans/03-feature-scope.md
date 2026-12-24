# 03 - Feature scope

Status: draft (2026-11-29)

Features from `02-feature-inventory.md`, grouped into phases by ID. Each phase
should produce something usable on its own. Nothing is final until the open
decisions in `04-decisions.md` are settled.

Principle (decided 2026-11-29): every feature is available to every user. The
app is self-hosted and open source, so there are no plans, paid tiers, seat
limits, table limits or feature gating.

## Deployment modes

Two modes (decision D10): static mode on GitHub Pages with browser-only
storage, and server mode as a self-hosted Rust binary.

| Area (inventory section) | Static mode | Server mode |
| --- | --- | --- |
| Canvas, tables, columns, data types, indexes, relationships, groups, notes (1-8) | yes | yes |
| Selection, undo, panels, shortcuts (9-11) | yes | yes |
| Diagram management (12) | local list in browser storage, open/upload file, Save, Save to file | dashboard, folders, server save, autosave |
| Playground (13) | static mode is the playground | also at `/draw` without login |
| Import (14) | yes, parsed in WASM; GitHub source (IM-16) from public repos, fetched by the browser from `raw.githubusercontent.com` (CORS checked 2026-12-19) | yes, the same: the browser fetches |
| Export (15) | yes, in browser | yes |
| Docs / data dictionary (16) | local view only | shareable, embeddable |
| Version history (17) | local snapshots in browser storage | full, shared with team |
| Sharing and embeds (18) | share by URL-encoded link, file download | public/private, embeds |
| Teams and permissions (19) | no | yes |
| Real-time (20), discussions (21), proposals (22) | no | yes |
| AI assistant (23) | user's own API key from the browser (verify provider CORS) | admin-configured provider |
| AI links (24) | yes (URL-encoded links) | yes |
| REST API (25), MCP (26) | no | yes |
| Templates (27) | bundled with the build | bundled, plus team templates |
| SQL formatter (28) | yes | yes |
| Accounts (29) | no | yes |

## Build order

UI first (decision D14): UI shell, then the canvas editor on a temporary
TypeScript core, then the Rust WASM core swapped in behind the same async
interface, then server mode.

## Phase 0: repository setup

Detailed plan: `12-phase-0.md`.

Before the UI work (`08-releases.md`, Roadmap placement):
- DR-01 repository setup, DR-02 CI, DR-03 version script and changelog,
  DR-06 acceptance check, DR-07 roadmap sync
- WS-01 website skeleton and Pages deploy with `/app/`
- CR-01 core protocol package
- Phase 0 and Phase 1 acceptance criteria

## Phase 1: single-user editor, static mode (MVP)

Goal: one person can open or upload a file, design a schema, save it locally,
import SQL and export SQL and images, on GitHub Pages.

- Canvas: CV-01, CV-02, CV-04 (minimap, moved from Phase 2 by the owner on
  2026-12-01), CV-05 (as Reset all positions) and CV-07 to CV-25 (snap to
  grid, fullscreen, batched loading, fit to view, zoom keys, design preview
  parity, presentation mode, focus mode, column display, issue badges,
  first-run tips, optimized view). Every feature the design preview has is in Phase 1
  (owner, 2026-12-02)
- Tables: TB-01 to TB-14 (incl. resizing, collapse and lock)
- Columns: CO-01 to CO-06, CO-08 to CO-15, CO-17 to CO-19, CO-21 column
  templates (SQL Server identity arrives with SQL Server in Phase 2)
- Databases: DB-01 (MySQL, PostgreSQL), DB-03 to DB-08 (our own type lists),
  DB-14 dialect change between MySQL and PostgreSQL (owner, 2026-12-02)
- Indexes: IX-01 to IX-05
- Relationships: RL-01 to RL-09 (RL-07 on delete / on update), RL-10
  notation choice, RL-12 lines shaped by hand, RL-13 line colors (owner,
  2026-12-18)
- Groups and notes: GR-01 to GR-10, SN-01 to SN-05
- Selection and history: SE-01 to SE-11
- Panels: NV-01, NV-02, NV-03 command palette, NV-05, NV-06, NV-07, NV-09,
  NV-11 keyboard shortcuts sheet
- Theme: TH-01 light and dark mode, TH-04 keyboard and screen reader
  support
- Shortcuts: everything in section 11 that maps to a Phase 1 feature
- Diagrams: PG-08 browser storage and local list, PG-09 open, upload and
  save to file (linked files), PG-11 Save as dialog, PG-17 autosave in
  static mode (D20), DM-04 make a copy
- Import: IM-01 (paste and upload), IM-02 to IM-07 for MySQL and PostgreSQL,
  with a simple built-in layout that places imported tables as one block
  beside the existing ones (placement for every source stays in Phase 2,
  listed there; the Auto layout command is in Phase 1 as Reset all
  positions)
- Export: EX-01, EX-02, EX-06, EX-07, EX-08 (no watermark)
- Core: CR-02 temporary TypeScript core in a worker, CR-05 conformance
  tests, CR-06 file format; schema checks EX-12
- Performance: PF-01 large diagram rendering (with CV-03), PF-02 memory
  panel, PF-03 budgets in CI
- Deploy: PG-10 static mode on GitHub Pages under `/app/`
- Website at the first public release: WS-02 landing page, WS-03 docs,
  WS-05 llms.txt, WS-06 changelog page, WS-10 website tests
- Release: DR-04 release workflows (first beta)

## Phase 1b: server mode foundation

Goal: the same editor, self-hosted, with accounts and server storage.

- Server: SV-01 to SV-09 (Axum server, Docker image, first-run setup,
  accounts, instance settings, server storage, SQLite or PostgreSQL, update
  check, source link)
- Accounts: AC-01, AC-02
- Diagrams: DM-01 dashboard, DM-03 save and autosave, DM-05 settings,
  DM-07 launchpad, DM-08 name and description, DM-10 favorites, DM-11
  diagram cards
- Core: CR-03 Rust core crate, CR-04 WASM build replacing the TypeScript
  core
- Release: DR-05 release build (binaries, checksums, Docker)
- Website: WS-07 download page

## Phase 2: sharing, history, formats

- Databases: SQL Server (DB-15, CO-07), MariaDB (DB-02, DB-11), SQLite
  (DB-10), schemas (DB-09), CHECK constraints (CO-20)
- Sharing: SH-01, SH-02, SH-03 (embeds), SH-04, DM-09 visibility badge
- Version history: VH-01 to VH-06, VH-08 version compare; NV-04 right
  panel
- Import: IM-16 GitHub source (IM-01's), IM-08, IM-09 DBML, IM-10 Rails,
  IM-11 JSON, IM-12 quick tools pages, IM-13, IM-14
- Export: EX-03 Laravel, EX-04 Blueprint, EX-05 Adonis, EX-10 Markdown for
  AI, EX-11 full export list, DBML (CM-10)
- Canvas: CV-06
- Navigation: NV-08 diagram switching
- Docs site: DC-01 to DC-07, EX-09, CO-16
- Playground: PG-01, PG-03, PG-04, PG-06, PG-07 (caps optional, PG-02 and PG-05 as
  instance settings)
- Tools: TL-01 SQL formatter
- Code mode (`05-code-mode.md`): CM-01 to CM-12 with Phase 2 DBML coverage
  (tables, columns, indexes, checks, refs with names, optional sides and
  delete / update actions, enums, notes, sticky notes, groups, records,
  schemas)
- Schema issue detection: missing PK, FK type mismatch,
  duplicate names

## Phase 3: teams and real-time

- Teams and permissions: TM-01 to TM-07, plus the instance admin's user
  management (SV-10); the rights matrix is D24
- Private embeds: SH-05 (moved from Phase 5 on 2026-12-25, D24)
- Folders: DM-02; multiple teams: DM-06
- Real-time: RT-01 to RT-07 (D26); autosave rules from DM-03
- Discussions: DS-01 to DS-10 (D27)
- Auth: OpenID Connect sign-in (TM-08; SAML not in this milestone, D25),
  teams from a claim (TM-10), audit log (SV-12)
- Email: SMTP settings (SV-11), invites (TM-09), notifications (AC-06) and
  password reset by email (AC-05; D6, D25; PostgreSQL as the app database moved to Phase 1b,
  SV-07)

## Phase 4: API, agents and AI

- REST API: AP-01 to AP-11 (OpenAPI spec)
- Website: WS-08 REST API and MCP reference pages
- MCP server: MC-01 to MC-07
- Proposals: PR-01 to PR-07, VH-07
- AI assistant with bring-your-own provider: AI-01 to AI-11
- AI links: AL-01 to AL-03

## Phase 4b: stable release

Goal: polish for the first stable release (1.0.0), built last, once every
feature before 1.0 exists.

- Onboarding: NV-10 optional guided tour for new users (owner request
  2026-11-30)
- Saving (D20, owner 2026-12-03): PG-18 install the app and use it
  offline, PG-19 merge changes made elsewhere, DM-12 lock a diagram and a
  read-only view, EX-13 editable PNG and SVG, EX-14 diagram HTML file
- User docs: every feature written in `docs/wiki/` for 1.0.0 (WS-03.4,
  owner 2026-12-03); before it, feature pull requests leave the docs as
  they are
- Help docs search over those docs in the command palette (NV-08's
  Later line, D23)

## Phase 5: beyond the basics

- Template gallery: TP-01 to TP-06 (our own templates from open source
  schemas, license checked), WS-09 template pages
- Advanced DBML: TablePartial, DiagramView, custom properties, module
  imports, data lineage, system architecture (`05-code-mode.md`)
- Generate a migration from the diff between two versions (VH-09)
- Native many-to-many with auto join table (RL-11)
- Views (DB-13), Oracle (DB-12)
- Localization (TH-02) and touch support (TH-03)
- AI chat history sync (AI-12)
- Versioned docs (WS-04) if not done earlier
- Credential-free import via one query on the user's database (IM-15)
- More dialects: Oracle; more framework exports: Prisma, Django, Rails,
  TypeORM, Drizzle
- VS Code extension (TL-02)
- Cloud storage (D19, after the stable release, owner 2026-12-02): cloud
  places in the PG-11 Save as dialog, PG-12 Google Drive, PG-13 OneDrive and SharePoint, PG-14
  Dropbox, PG-15 GitHub, PG-16 opt-in providers
- AI chat history synced to the server

## Not building

These only exist to sell paid plans, so they have no place in a free
self-hosted app:
- Billing, plans, invoices, discounts (AC-03, AC-04)
- AI credits (AI-11): replaced by optional per-user usage limits an instance
  admin can set, off by default
- Watermarks on free exports (EX-07)
- Table, diagram, user and playground caps (PG-02, PG-05): available as
  optional instance settings, off by default

Out of scope for now:
- Connecting to live databases with stored credentials, running migrations,
  data browsing
