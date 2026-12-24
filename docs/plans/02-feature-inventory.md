# 02 - Feature inventory

Status: draft (2026-11-29), verified in a second full pass the same day

The full list of product features, area by area. Each feature has an ID so
the scope doc, acceptance criteria and later tasks can refer to it. Code mode
features (CM) are in `05-code-mode.md`.

Legend
- Every feature is available to every user, with no plans or gating (D2a).
- (verify) = detail to confirm when the feature is designed.
- Self-host note = how the feature behaves in a self-hosted open source app.

## 1. Canvas

- CV-01 Infinite canvas with pan and zoom; trackpad pan and pinch zoom,
  mouse wheel zoom with smart zoom steps
- CV-02 Grid background, dots or lines by user choice (hidden in print
  export)
- CV-03 Viewport culling: only tables in view are rendered, for large diagrams
- CV-04 Minimap, docked above the bottom-right toolbar, toggle with Alt+M
  (Option+M on Mac) or from the canvas toolbar menu
- CV-05 Auto layout (Ctrl/Cmd+Shift+L): tight spacing, fewer crossing lines,
  respects groups and nested tables; in Phase 1 as Reset all positions (canvas
  `...` menu and View menu, after a confirmation), designed in the design
  preview (owner, 2026-12-02)
- CV-06 New tables from AI, suggestions or imports land as one block beside
  the tables they link to, not at the origin
- CV-07 Hover outline on tables, groups and sticky notes
- CV-08 Locate highlight: a located node pulses a glow (from sidebar, command
  palette, AI chat or a discussion thread)
- CV-09 Selecting a table highlights its attached relationships
- CV-10 Node stays selected while panning
- CV-11 "Add new" toolbar to place tables, groups and notes precisely
- CV-12 Collapse all expanded tables (one button)
- CV-13 Double-click a table header, group header or sticky note to rename
- CV-14 Snap to grid
- CV-15 Fullscreen toggle (handles browsers without the Fullscreen API)
- CV-16 Large diagrams open in batches, so the tab stays usable while loading
- CV-17 Fit content within view; zoom in `=`, zoom out `-`, zoom buttons with
  smart steps; hold Space to pan
- CV-18 Selected table is brought to the front
- CV-19 The real canvas looks and behaves like the design preview for every
  feature both have, checked by comparing them in CI (owner, 2026-12-02)
- CV-20 Presentation mode: the canvas alone, read-only, with pen, highlighter,
  laser pointer, arrow, box, text and eraser; drawings are never saved
- CV-21 Focus mode (F): dims tables not linked to the selected ones
- CV-22 Column display: every column, key columns only or table names only
- CV-23 Issue badges on tables, opening the Issues panel
- CV-24 First-run tips on an empty diagram
- CV-25 Optimized view: a Preferences switch, off by default, that turns on the levels of detail and rectangles when zoomed out (owner, 2026-12-18)

## 2. Tables

- TB-01 Add table from toolbar or `T`, then click the canvas to place it
- TB-02 New table gets a default `id` column; focus goes to the name input
- TB-03 Rename via pencil icon or double-click on the header
- TB-04 12 table colors (footer swatch)
- TB-05 Table comment (options menu); exported in SQL for all dialects
- TB-06 Duplicate table with its columns, indexes and attributes
- TB-07 Delete table removes its columns, indexes and relationships
- TB-08 Dropping a table onto a group makes it a child of that group
- TB-09 Renaming a table updates foreign keys that point to it
- TB-10 Expand and collapse a table in the left panel
- TB-11 Resize a table on the canvas
- TB-12 Empty table name falls back to a default name
- TB-13 Collapse one table on the canvas (header chevron, inspector, menu)
- TB-14 Lock a table in place

## 3. Columns

- CO-01 Add column via left panel or Ctrl/Cmd+Enter (added at bottom; with no
  table selected, added to the last table)
- CO-02 Inline controls per row: name, data type, nullable toggle (`N`,
  shown as `?` on canvas), key type (Primary key, Unique, Index, None)
- CO-03 Data type picker: searchable, filtered by the diagram's database,
  accepts params like `varchar(255)`, `decimal(8,2)`
- CO-04 Attributes row (the row's toggle or the `...` menu); options depend
  on type and database
- CO-05 Default value with an inferred kind: Function (exported unquoted,
  e.g. `now()`, `uuid_generate_v4()`, `CURRENT_TIMESTAMP`), Number (unquoted),
  String (quoted). Wrapping in single quotes forces a string. PostgreSQL
  allows any function; MySQL and SQL Server only known built-ins
- CO-06 Auto increment: MySQL, integer types only (`AUTO_INCREMENT`)
- CO-07 Identity: SQL Server, seed and increment (default 1,1), click `(1,1)`
  to edit (`IDENTITY`)
- CO-08 Unsigned: MySQL, integer types only
- CO-09 Enum values: comma-separated list; included in all exports
- CO-10 Set values: MySQL only
- CO-11 Array types: PostgreSQL only, e.g. `text[]`, `int[][]`
- CO-12 Column comment; chat-bubble icon on canvas; exported in SQL
- CO-13 Reorder by dragging the handle shown on hover
- CO-14 Deleting a column removes its relationships and index entries
- CO-15 Changing type clears attributes that no longer apply
- CO-16 Copy a link to a single column (from Docs, see DC-04)
- CO-17 Selected column highlighted in both the sidebar and the canvas
- CO-18 Sensible default lengths (e.g. VARCHAR, CHAR). New columns use the
  diagram's "Default column datatype" setting (default `bigint`), which can
  include params such as `CHAR(36)` (see DM-05)
- CO-19 Cut, copy and paste work inside text fields without triggering canvas
  shortcuts
- CO-21 Column templates: id primary key, timestamps, soft delete

## 4. Databases and data types

- DB-01 Diagram database ("driver"): MySQL (default), PostgreSQL, SQL Server
  (SQL Server is DB-15, MariaDB DB-02 and DB-11, SQLite DB-10)
- DB-02 MariaDB listed as supported: in the dialect choices, `?driver=mariadb`
  and detected from `mariadb-dump` output; its own types and SQL are DB-11
- DB-03 Hosted variants for import: Supabase, Neon, RDS, PlanetScale,
  Azure SQL
- DB-04 Driver sets available types, attributes and DDL parsing
- DB-05 Driver can be set by URL (`?driver=mysql|pgsql|sqlsrv`) or
  auto-detected from imported SQL
- DB-06 Per-driver type catalog served by the API (`GET /data-types?driver=`).
  Each type has name, aliases, params, param values, options and a family
  (e.g. `bigint` family bigInteger alias `int8`; `varchar` param length alias
  `character varying`). We build our own catalog per dialect
- DB-08 Dialect auto-detection hints: SERIAL, JSONB mean PostgreSQL;
  NVARCHAR, IDENTITY mean SQL Server
- DB-07 Types to support explicitly: geometry, geography (all
  drivers), MySQL SET, YEAR, DATE, PostgreSQL arrays

## 5. Indexes

- IX-01 Single-column index via the column key type: Primary (key icon),
  Unique (snowflake icon), Index
- IX-02 Composite index via Add Index (Ctrl/Cmd+'): pick 2+ columns and a
  type (Primary, Unique, Index)
- IX-03 Composite indexes shown as a section under the columns; hidden when
  none; reorder by drag
- IX-04 Add index to the selected table, or to the last table when none is
  selected
- IX-05 Over-long auto-generated index names are shortened on SQL export

## 6. Relationships

- RL-01 Draw a relationship by dragging between columns
- RL-02 Types: one-to-one, one-to-many, many-to-one. Many-to-many is not a
  native type (DBML `<>` is skipped on import)
- RL-03 Relationship popup: edit, swap source and destination, delete;
  positioned to avoid covering tables; hidden in view-only mode
- RL-04 Selected relationship shows animated direction lines and highlights
  source and destination columns
- RL-05 Right-click a relationship to delete it
- RL-06 Foreign keys import as relationships with inferred cardinality
- RL-07 On delete / on update actions (cascade, restrict, set null, set
  default, no action), and a choice of line notation (labels such as `1` and
  `0..*`, or crow's foot)
- RL-08 Line routing handles several relationships on one column
- RL-09 Lines are auto-routed at right angles with rounded corners, with an
  optional bend point (RL-09.2)
- RL-12 Shape a line by hand: handles on every segment and corner, Tidy line
  and Reset line
- RL-13 Line colors: a color for each relationship line from the expanded
  popup, the 12 table colors (owner, 2026-12-18)

## 7. Table groups

- GR-01 Create via Add Group (drag bounds, name, optional color) or select
  tables then "Create group"
- GR-02 Add a table by dragging it in; remove by dragging out or
  "Remove from group"
- GR-03 Group moves as one; collapse for focus
- GR-04 Resizing does not change membership; one group per table; no nesting
- GR-05 Group actions: Delete (keep children), Delete all, Duplicate, set
  color for the whole group, rename (header double-click, context menu or
  inspector)
- GR-06 Visual only, not part of the SQL schema
- GR-07 Create group from selected tables or notes with Ctrl/Cmd+G
- GR-08 Group has an optional comment and a collapsed state (from the API
  schema)
- GR-09 Group toolbar and inspector settings: name and the 12 colors; new
  groups take the next color
- GR-10 Reorder groups in the Tables list

## 8. Sticky notes

- SN-01 Add with `N` or toolbar; placed over a group becomes its child
- SN-02 8 pastel colors (default warm yellow)
- SN-03 Font sizes S 16px, M 18px, L 20px, XL 22px
- SN-04 Resize by edges and corners
- SN-05 Visual only; shown in image exports, not in SQL

## 9. Selection, clipboard and history

- SE-01 Multi-select with Shift-click, Shift-drag or lasso; lasso previews
  what it will include
- SE-02 Select all tables (Ctrl/Cmd+A)
- SE-03 Cut, copy, paste, duplicate (Ctrl/Cmd+X, C, V, D); duplicating a
  selection keeps relationships between the copied tables
- SE-04 Undo (Ctrl/Cmd+Z) and redo (Ctrl/Cmd+Shift+Z): moves, column edits,
  relationship removal, imports. One AI response is one undo step
- SE-05 Right-click menu: Copy, Cut, Duplicate, Delete on tables, groups and
  notes; Add column and Add index on tables; Paste, Select all, Deselect all,
  Create group on the canvas; Discuss; View docs. Opens with several items
  selected
- SE-06 Inspector panel for multi-select bulk actions (move, group, recolor)
- SE-07 Bulk color change for selected tables or a group
- SE-08 "Locate nodes" button scrolls the canvas to the selection
- SE-09 Esc deselects or exits multi-select; Delete or Backspace deletes
- SE-10 Arrange: align and space several selected tables
- SE-11 Arrow keys nudge the selection by grid steps

## 10. Panels and navigation

- NV-01 Left panel: table list sidebar, table editor, inspector; toggle with
  Ctrl/Cmd+Shift+\
- NV-02 Locate / jump to a table from the left panel
- NV-03 Command palette (Ctrl/Cmd+K, owner 2026-12-02): suggested actions, search any action,
  jump to any table or column, fuzzy matching
- NV-04 Right panel: version history, discussions, proposals, AI chat
- NV-05 Menu bar: File (Import, Export, Version history, Make a copy,
  Diagram settings, Close), Edit (undo, redo, clipboard, selection, grouping,
  search, delete, Take to your AI), Share
- NV-06 Tooltips open on click
- NV-07 Search tables and columns
- NV-08 Help docs search; quick switching between diagrams
- NV-09 Canvas shortcuts are disabled while typing in panels (e.g. AI chat)
- NV-10 Optional guided tour for new users: offered once on first visit,
  skippable at any step, can be finished or dismissed, and restarted from
  Help; it walks through the main editor areas on a sample diagram and
  never changes the user's own diagrams (owner request 2026-11-30, built
  last so it shows the finished UI)
- NV-11 Keyboard shortcuts sheet (Help menu, Ctrl/Cmd+/)

## 11. Keyboard shortcuts

Default keyboard shortcuts.

| Action | Shortcut |
| --- | --- |
| Add table | T, or Ctrl/Cmd+Shift+Enter |
| Add sticky note | N |
| Add column (selected or latest table) | Ctrl/Cmd+Enter |
| Add index (selected or latest table) | Ctrl/Cmd+' |
| Toggle left panel | Ctrl/Cmd+Shift+\ (confirmed in code) |
| Open AI | Ctrl/Cmd+. |
| Command palette | Ctrl/Cmd+K (owner, 2026-12-02) |
| Keyboard shortcuts sheet | Ctrl/Cmd+/ |
| Zoom to selection | Shift+2 |
| Focus mode | F |
| Nudge the selection | Arrow keys (Shift: four grid steps) |
| Rename the selected table or group | F2 |
| Search tables and columns | Ctrl/Cmd+F (confirmed in code; docs page typo) |
| Save | Ctrl/Cmd+S |
| Undo / redo | Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z |
| Select all | Ctrl/Cmd+A |
| Cut, copy, paste, duplicate | Ctrl/Cmd+X, C, V, D |
| Delete selection | Delete or Backspace |
| Deselect, exit multi-select | Esc |
| Create group | Ctrl/Cmd+G |
| Auto layout | Ctrl/Cmd+Shift+L |
| Minimap | Alt/Option+M |
| Pan | hold Space |
| Lasso multi-select | hold Shift |
| Zoom in / out | = / - |
| Fit content to view | (listed, no key shown) |
| Discussions panel | Ctrl/Cmd+; |
| New discussion on selection | Ctrl/Cmd+Shift+; |
| Hide or show discussion badges | Ctrl/Cmd+Alt/Option+; |
| Take to your AI | Alt/Option+K |
| Step through proposal changes | Left / Right arrows |
| Search in Docs (on the docs site) | Ctrl/Cmd+K |

Search gets its own shortcut (Ctrl/Cmd+F), separate from the command
palette.

## 12. Diagram management

- DM-01 Dashboard listing diagrams: preview thumbnails, database type shown,
  sort by updated (default), created or name
- DM-02 Folders: create folder, rename folder, "Move to folder" from a
  diagram's menu, "All team diagrams" view; option hidden when a team has no
  folders. Personal diagrams have folders too (D24)
- DM-10 Favorite diagrams (add and remove)
- DM-11 Diagram cards show Public or Private, created and edited dates; a
  read-only state when access lapses
- DM-07 Launchpad for new diagrams: the dashboard's New diagram flow
  (start empty, import SQL or open a file); an empty diagram then shows
  the first-run card (CV-24), not a second screen (decided 2026-12-12)
- DM-08 Diagram name and description (edit modal on the dashboard)
- DM-09 Public diagrams show a visibility badge in the editor navbar
- DM-03 Save button (always available) plus autosave about a second after
  editing stops and at least every 20 seconds (as static mode, PG-17), on
  by default, switchable in File > Diagram settings with an interval of 20
  seconds, 1 minute or 5 minutes. On a server with live
  editing changes are saved as they are made, without autosave (RT-07)
- DM-04 Make a copy (from dashboard card menu or File > Make a copy): into a
  new diagram or appended into an existing one; across teams if allowed
- DM-05 Diagram settings dialog: name (the URL is `/d/<id>` with no slug,
  so renaming never breaks a link; decided 2026-12-12), description (with
  "Generate with AI"), view access (public or private), database driver
  (changed from the status bar badge, DB-14), editor config: default table
  color (a chosen color or auto assign), default column datatype with
  params, table comments collapsed, autosave on or off and its interval
- DM-06 Multiple teams per user; choose team when saving; move a diagram
  between a person and a team (D24)

## 13. No-account playground (static mode)

- PG-01 Full editor without sign-up; saves to browser storage after
  every change (server mode at `/draw`, D22)
- PG-02 Optional table cap per diagram (instance setting, off by default)
- PG-03 "Save this diagram" moves it into an account (sign up, or pick a team)
- PG-04 Open from URL: `#ddl=<url-encoded SQL>` (parsed in the browser by
  the core, in both modes; a URL hash never reaches a server),
  `#patch=<url-encoded JSON>` (the core's `apply` operations, so groups and
  notes too, D22), `#dbml=`, and `#gh=` (a GitHub repo or file), with `?driver=`
- PG-05 Snapshot links expire after 30 days unopened; opening extends to
  a year (instance setting, off by default)
- PG-06 Supports paste, upload and GitHub imports without login
- PG-07 Without an account, share gives a snapshot link (frozen copy: a
  `#snapshot=` link in static mode, `/snapshot/<id>` stored on a server);
  with an account, a live link (SH-02)

Self-host note: keep the playground as a "local only" mode; caps are optional
instance settings.

## 14. Import

- IM-01 Entry: File > Import. Sources: paste text, upload file, or GitHub
  (repo URL or file URL; looks for `db/schema.rb`, `db/structure.sql`,
  `database/schema/mysql-schema.sql`, `database/schema/pgsql-schema.sql`).
  The GitHub source is IM-16 (Phase 2)
- IM-02 Format auto-detected, with manual override
- IM-03 Name clash: "Keep both" or "Override existing"; imports add, never
  wipe; undo after import
- IM-04 Import log listing what was imported and skipped
- IM-05 SQL DDL (MySQL/MariaDB, PostgreSQL, SQL Server): tables, columns,
  types, nullability, defaults, primary keys, unique, indexes, foreign keys
  as relationships, table and column comments (MySQL, PostgreSQL;
  `COMMENT ON TABLE`), enum and set values, arrays
- IM-06 Skipped and logged: views, triggers, procedures, INSERTs. Parser has
  a size limit
- IM-07 Importer edge cases handled: `USING BTREE`, AUTO_INCREMENT on
  indexed columns, duplicate and composite foreign keys, PostgreSQL CHECK
  constraints, multi-element array defaults
- IM-08 Docs give dump commands: mysqldump, SHOW CREATE TABLE, pg_dump,
  SSMS Generate Scripts, `php artisan schema:dump`, Prisma
  `migrate diff --script`, Rails `structure.sql`
- IM-09 DBML: tables, columns, `Ref`s, enums, indexes, TableGroups as groups,
  notes as comments, Note blocks as sticky notes, with code mode's parser,
  so it reads what code mode reads (many-to-many, composite FKs, expression
  indexes, header colors, checks, records). Skipped: Phase 5 DBML
  (TablePartial, DiagramView and the like). Errors with line numbers
- IM-10 Rails `schema.rb`: create_table (implicit id, UUID PK, id: false),
  timestamps, references/belongs_to, add_foreign_key, indexes, composite PKs.
  Skipped: polymorphic relationships, partial index conditions, operator
  classes (expression indexes import, as the model holds them)
- IM-11 Our JSON format (full snapshot, round trip)
- IM-12 Quick tools pages: SQL to diagram, DBML to diagram (dialect:
  auto-detect, MySQL, MariaDB, PostgreSQL, SQL Server, SQLite), app routes
  under `/tools/` in both modes
- IM-13 Imported foreign keys also link to tables already on the canvas
- IM-14 Multi-step import modal (source, options, log)

## 15. Export

- EX-01 Scope-first export modal: whole diagram or selected tables or group
  (subset export) for every format
- EX-02 SQL DDL for MySQL, PostgreSQL, SQL Server: one CREATE TABLE per
  table with columns, PKs, indexes, comments; foreign keys as ALTER TABLE at
  the end
- EX-03 Laravel migrations: zip, one class per table, Laravel file naming,
  Blueprint, tables after the tables they reference (foreign keys in a
  cycle in a last migration), foreign key checks disabled and re-enabled
- EX-04 Laravel Blueprint `draft.yaml`
- EX-05 AdonisJS migrations (Lucid over Knex, AdonisJS 6 and 7; 4 and 5
  are end of life)
- EX-06 JSON (full snapshot with groups, notes, colors, layout)
- EX-07 Image: WebP (default), PNG, JPG; quality "Standard (fast)" or
  "High quality" (WebP and JPG; PNG is lossless); scale Standard (1.25x) or
  Large (2x); styles "Online docs" (canvas background) or "Print" (clean
  white, no grid or shadow); capped at 25 megapixels and 16,384 px per edge;
  no watermark
- EX-08 SVG, generated in the browser, background transparent or
  white
- EX-09 Data dictionary PDF (see DC-05)
- EX-10 Markdown "for AI" export, downloadable from the export dialog (see
  AI-10)
- EX-11 Export dialog formats: MySQL, MariaDB, PostgreSQL, SQL Server,
  SQLite (each for a diagram of that dialect), Image, SVG, JSON, Markdown
  for AI, Laravel Migrations, Laravel Blueprint, AdonisJS, DBML (CM-10),
  Data dictionary PDF. Rails, Prisma and others later (Phase 5)


## 16. Docs (data dictionary)

- DC-01 Auto-generated, read-only reference site per diagram, always in sync
- DC-02 One page per table: column types, defaults, indexes, comments
- DC-03 Search tables and columns (Ctrl/Cmd+K); follow foreign keys
- DC-04 Copy link to a column
- DC-05 Export full data dictionary as PDF
- DC-06 Public docs can be embedded; private docs follow diagram permissions
- DC-07 Open from navbar "Docs" or right-click table > View docs

## 17. Version history

- VH-01 Tag a version (File > Tag a version, the History panel or the
  command palette) with name and note
- VH-02 History panel in the right panel, tagged versions only
- VH-03 Preview a version as read-only in a new tab
- VH-04 Restore overwrites the current diagram
- VH-05 Canvas diff mode comparing two versions (added, changed, removed)
- VH-06 Public diagrams show version names and dates, hide authors and notes
- VH-07 Automatic version before applying a proposal ("Before applying: ...")
- VH-08 Compare two schema versions side by side (added tables, removed
  columns, renames)

## 18. Sharing, visibility and embeds

- SH-01 Visibility: public (anyone with link can view) or private
- SH-02 Share > Manage access dialog
- SH-03 Embed via iframe (Share > Embed): pan, zoom, full screen, auto
  updates; public diagrams only; works in Notion, Confluence, any site
- SH-04 Canvas and embed links retrievable via API and MCP for PRs and READMEs

## 19. Teams, roles and permissions

- TM-01 Teams; invite members by email with a role; remove members
- TM-02 Team roles: Member (create diagrams and folders, per-diagram
  access), Admin (all diagrams, manage members), Owner (plus owners and
  delete team); no billing, so one admin role (D24)
- TM-03 Per-diagram access levels: view, comment, edit, admin
- TM-04 Grant access to members or user groups; change or revoke
- TM-05 User groups: users in many groups; default groups granted to every
  new diagram at a chosen level
- TM-06 Guests: invite by email to one diagram, view or comment only, do not
  count as seats
- TM-07 Owners, team admins and diagram admins manage access
- TM-08 Single sign-on with OpenID Connect; SAML through an identity broker
  (D25). The audit trail is SV-12
- TM-09 Invitations by email, beside the link to copy
- TM-10 Teams filled from a claim of the identity provider

Self-host note: an instance admin role (manage users, settings, SMTP,
SSO) beside teams, without access to their diagrams (SV-10, D24).

## 20. Real-time collaboration

Decision: D26 in `04-decisions.md`.

- RT-01 Multiplayer editing with instant updates, and a named outcome for
  every conflict
- RT-02 Live cursors and selections; avatars of who is present
- RT-03 Discussions sync live
- RT-04 The live connection: who may join, a level that changes, going
  offline and coming back, a server that restarts
- RT-05 Undo and redo of one's own steps only
- RT-06 Code mode with several people
- RT-07 Saving and versions while live: changes are saved as they are made

## 21. Discussions

Decision: D27 in `04-decisions.md`.

- DS-01 Threads on a table, group, sticky note, or the whole diagram
- DS-02 Start via right-click > Discuss, Ctrl/Cmd+Shift+;, or Discussions
  panel > New thread
- DS-03 Numbered badges on nodes with open threads; unread indicators
- DS-04 Resolve (moves to Resolved tab); a new reply reopens
- DS-05 Re-anchor: reselect node or detach; threads survive table deletion
  ("Deleted table" chip), undo restores
- DS-06 "Can comment" permission: reply and resolve without edit rights;
  editors and admins can delete any thread or message, and each person
  changes and deletes their own messages
- DS-07 Anonymous public viewers never see threads
- DS-08 Hide or show discussion badges (Ctrl/Cmd+Alt/Option+;)
- DS-09 Mentions, and mails for a mention and an answer
- DS-10 Message text: a small part of Markdown, and nothing in it runs

## 22. Proposed changes (review flow)

- PR-01 Agents and scripts propose changes via API or MCP; diagram unchanged
  until an editor applies
- PR-02 Proposals pane with badge; "Edited since" label
- PR-03 Canvas diff: added dashed green, changed amber, removed red,
  untouched faded; arrow keys step through; Hide unchanged; Show layout
  changes
- PR-04 Apply (auto version first), Decline with reason (500 chars), Undo
  after apply, Reopen
- PR-05 Stale check: apply refused if the diagram changed just before
- PR-06 Proposals expire after 30 days; reopen adds 30 days
- PR-07 Only editors apply or decline; agents cannot apply their own

## 23. AI assistant

- AI-01 Chat panel (sparkle icon), needs edit access; enable once
- AI-02 Quick actions: Generate schema, Review schema, Explain schema, Add
  tables
- AI-03 Generate full schemas incl. groups and sticky notes with open
  questions; large schemas in batches with progress
- AI-04 Review: missing indexes, naming drift, normalization issues; detects
  the schema's naming convention; suggestion cards pinned to tables; apply
  one, batch apply, dismiss
- AI-05 Refactor: rename, add FKs, split wide tables, junction tables
- AI-06 Q&A about the schema; organize layout
- AI-07 Diff summary per response, "View changes", "Undo all", stop and
  regenerate
- AI-08 Layout-aware placement of new tables
- AI-09 Chat history stored in browser only; `/new` resets
- AI-10 "Take to your AI" (Alt/Option+K): copy the diagram or selected
  tables and notes as Markdown with instructions, shows table count and a
  token estimate; paste the AI's reply back and the changes are extracted
  for review before applying
- AI-11 Optional per-user usage limits (admin setting, off by default);
  clear error when the AI provider fails

Self-host note: bring your own LLM endpoint and key (OpenAI compatible,
Anthropic, local).

## 24. AI link generation

- AL-01 AI prompt page: copyable prompts for any AI chat that return an
  `/app/#ddl=` or `#patch=` link opening the diagram
- AL-02 Published `/llms.txt`, `/llms-full.txt`, `/agents.md`
- AL-03 Published schema patch contract (`/schema-patch-contract.json`)

## 25. REST API

- AP-01 Base `/v1`; personal access tokens (Account > API tokens), one team
  per token, expiry 30d / 90d / 1y / 2y, revocable, shown once, scopes Read
  or Read and write
- AP-02 `GET /diagrams` (cursor pagination, limit 1-100)
- AP-03 `GET /diagrams/{uuid}` (status ready or failed, poll_after_seconds)
- AP-04 `GET /diagrams/{uuid}/schema` (JSON, or Markdown with
  `Accept: text/markdown` / `?format=ai`; `?level=simple`)
- AP-05 `GET /diagrams/{uuid}/schema-full` (positions, colors, groups,
  notes; re-importable)
- AP-06 `POST /diagrams` (ddl or patch, name, driver; 201 or 202 while
  importing; idempotent for 2 minutes)
- AP-07 `POST /diagrams/{uuid}/proposals`; `GET /proposals/{uuid}`
- AP-08 `GET /data-types?driver=`, `GET /schema-patch-contract`
- AP-09 Responses `data` / `error` with stable codes (unauthenticated,
  invalid_token, not_found, diagram_not_ready,
  insufficient_scope, editor_required, invalid_schema, rate_limited)
- AP-10 ETags and 304s; rate limits with X-RateLimit headers and Retry-After;
  size limits (DDL 200 KB, patch 500 KB)
- AP-11 OpenAPI 3.1 spec published; versioning policy (no breaking change
  within v1)

## 26. MCP server

- MC-01 Hosted at `/mcp`, streamable HTTP, JSON-RPC over POST
- MC-02 Anonymous tool: `visualize_schema` (SQL or patch to playground link)
- MC-03 Read tools: `list_diagrams` (limit, cursor), `get_schema` (diagram,
  level simple/detailed, Markdown), `get_diagram_link` (canvas and embed
  URLs), `get_driver_rules` (types, patch format, limits),
  `get_proposal_status` (state, applied version, decline reason, expiry)
- MC-04 Write tools: `create_diagram` (ddl or schema, name, driver;
  answers within 15 s or reports importing), `propose_diagram_changes`
  (diagram, schema, title, message; returns review URL)
- MC-07 Tool list depends on token scope; every tool returns Markdown;
  errors as `isError` with a code
- MC-05 Bearer token auth; setup snippets for Claude Code, Codex, Cursor,
  VS Code
- MC-06 Rate limits per IP and per token

## 27. Template gallery

- TP-01 200+ templates from open source packages and real apps
- TP-02 Tabs: Featured, Popular, New, All; 16 tags (Open-source, Laravel,
  WordPress, CMS, Python, Django, Web frameworks, PHP, Sample apps, Rails,
  SaaS starter-kits, Node.js, Lumen, Symfony, Adonis, PrestaShop)
- TP-03 Card: thumbnail, name, one-line description, tags, a count
- TP-04 Detail page: about text, what the schema covers, design notes,
  related templates, Clone CTA
- TP-05 Clone a template into your team and edit
- TP-06 Search in the template gallery; usage counts on cards

## 28. Tools

- TL-01 SQL formatter (in browser): MySQL, PostgreSQL, SQL Server, SQLite;
  indent, tabs, style, keyword/type/function/identifier case, AND/OR
  placement, width, spacing, semicolon placement; "Turn this into a diagram"

## 29. Accounts

- AC-01 Sign up, log in, profile, manage account
- AC-02 Delete account (deletes the user's data and the teams they are
  alone in; a team with other members needs another owner first, D24)
- AC-03 Not used (no billing in a free app)
- AC-04 Not used (no discounts needed)
- AC-05 Password reset by email
- AC-06 Email notifications: confirmed address, a choice for each kind,
  unsubscribe link

Self-host note: instance setup (first admin), SMTP config, user management
and an optional public sign-up toggle.

## 30. Our additions

Features many diagram tools lack, plus the platform work that makes
DBTableSketch a self-hosted product. Phases are in `03-feature-scope.md`.
Code mode features (CM) are in `05-code-mode.md`.

Editor and schema
- RL-10 Relationship line notation choice: labels (`1`, `0..*`) or crow's
  foot (diagram setting)
- RL-11 Native many-to-many relationships with a join table helper
- CO-20 CHECK constraints, column level and table level
- DB-09 Schemas / namespaces (PostgreSQL, SQL Server)
- DB-10 SQLite as a diagram dialect
- DB-11 MariaDB as its own dialect: its own type catalog (MySQL's types plus
  `uuid`, `inet4`, `inet6`) and SQL writer, where MariaDB differs from MySQL
- DB-12 Oracle dialect (later)
- DB-13 Views (later)
- DB-14 Changing a diagram's dialect converts types and reports anything
  that could not convert exactly
- DB-15 SQL Server as a diagram dialect (type catalog, `?driver=sqlsrv`,
  import of SQL Server and Azure SQL scripts, SQL export; the Phase 2 piece
  of DB-01, with identity CO-07)
- VH-09 Generate a migration from the diff between two versions
- SH-05 Embeds of private diagrams for signed-in viewers
- AI-12 AI chat history synced to the server
- IM-15 Credential-free import: run one read-only query on your own database
  and paste the result
- IM-16 Import from GitHub: a repository or file address, the four known
  schema paths, public repositories fetched by the browser from
  `raw.githubusercontent.com` in both modes (the GitHub source of IM-01)
- EX-12 Schema issue detection: errors and warnings listed with the object,
  checked after every change and before export
- TL-02 VS Code extension (later)

Static mode
- PG-08 Save to browser storage (IndexedDB) with a local diagram list; the
  app asks the browser to keep its storage so saved diagrams are not cleared
- PG-09 Open and upload files; Save to file (File System Access API where
  supported, download elsewhere); a diagram opened from or saved to a file
  stays linked to it, and Save writes that file too (Chrome, Edge)
- PG-10 Static mode deployed on GitHub Pages under `/app/`
- PG-11 Save as dialog choosing where a diagram goes: this device (a linked
  file), browser storage or a download, with a clickable save status and a
  first-visit question; connected cloud providers join it later (D19, D20)
- PG-12 Google Drive: open and save diagrams, linked like a file (D19)
- PG-13 OneDrive and SharePoint, personal and work accounts (D19)
- PG-14 Dropbox (D19)
- PG-15 GitHub: open and save a diagram file in a repository, as a commit
  (D19)
- PG-16 Cloud providers are opt-in: shown only when configured with a
  client id, their scripts loaded only once the user picks one (D19)
- PG-17 Autosave for diagrams saved to the browser or to a linked file
  (D20)
- PG-18 Install the app (progressive web app) and use it offline (D20)
- PG-19 Merge changes made elsewhere into the open diagram instead of
  choosing one version (D20)
- DM-12 Lock a diagram (saved in the file, read-only for everyone until
  unlocked) and a read-only view for this tab (D20)
- EX-13 Editable images: PNG and SVG exports can carry the diagram, and
  opening or dropping one opens the diagram again (D20)
- EX-14 Diagram HTML file: one file holding the diagram that opens the app
  with it (D20)

Core
- CR-01 Core protocol package (`packages/core-protocol`): message types for
  the UI to core interface (`09-core-interface.md`)
- CR-02 Temporary TypeScript core in a Web Worker
- CR-03 Rust core crate: diagram model, validation, import, export, layout,
  search
- CR-04 Core compiled to WASM, split into `core.wasm` and a prefetched
  `import.wasm`, running in a Web Worker
- CR-05 Conformance test suite run against both cores
- CR-06 Diagram file format with `format_version` and upgrade steps
  (`06-data-model.md`)

Performance
- PF-01 Large diagram rendering: viewport subscription, level of detail when
  zoomed out, virtualized lists (D11)
- PF-02 Memory and performance panel, opt-in (D12)
- PF-03 Performance budgets checked in CI (frame rate, import time, WASM
  size)

Theme and access
- TH-01 Light and dark theme, following the system setting by default
- TH-02 Localization (later)
- TH-03 Touch support for tablets (later)
- TH-04 Keyboard navigation and screen reader support across the editor

Server mode
- SV-01 Rust server (Axum) serving the embedded app, one binary
- SV-02 Docker image `ghcr.io/shibbirweb/dbtablesketch`
- SV-03 First-run setup creates the instance admin
- SV-04 Email and password accounts, sessions
- SV-05 Instance settings: public sign-up toggle, optional limits (none
  in Phase 1b); SMTP is SV-11
- SV-06 Server storage with autosave
- SV-07 SQLite by default, PostgreSQL optional for the app database
- SV-08 Update check (off, manual, daily)
- SV-09 Source code link in the app footer (AGPL)
- SV-10 User management by the instance admin: list, invite, suspend and
  delete accounts, more than one admin
- SV-11 Email over SMTP: settings, test email, sending
- SV-12 Audit log of access, teams, accounts and settings, with export

Distribution and releases (`08-releases.md`)
- DR-01 Repository setup: `develop` and `main`, rulesets with every check
  required, community files and templates
- DR-02 CI workflow with gate jobs
- DR-03 Version script and hand-written changelog
- DR-04 Prepare release, beta publish, stable promote and stable publish
  workflows
- DR-05 Release build: server binaries, checksums, Docker images
- DR-06 Acceptance check script
- DR-07 Roadmap sync scripts (issues, milestones, project board)

Website (`07-site.md`)
- WS-01 Website skeleton (SvelteKit static) and Pages deploy workflow
- WS-02 Landing page
- WS-03 Docs pages synced from `docs/wiki/`, with search
- WS-04 Versioned docs (`/`, `/next/`, `/vX.Y/`)
- WS-05 `llms.txt` and Install with AI prompt
- WS-06 Changelog page
- WS-07 Download page
- WS-08 REST API and MCP reference pages
- WS-09 Template gallery pages
- WS-10 Website tests: Playwright, axe, Lighthouse
