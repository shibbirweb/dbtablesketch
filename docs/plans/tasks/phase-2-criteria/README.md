# phase-2-criteria Acceptance criteria for Phase 2 (#842)

Milestone 0.3.0 (Phase 2: sharing, history, formats and code mode) has 62 features and no acceptance criteria yet. The acceptance README says criteria are written per phase, before the phase starts. This task writes numbered, testable criteria for every Phase 2 feature in `docs/plans/acceptance/`, following its README, and settles the decisions Phase 2 needs first, in `docs/plans/04-decisions.md`. Every Phase 1 and Phase 1b criterion is ticked except the owner's first beta (DR-04.2); spike #308 (`dbml-rs` for code mode) runs beside this task in its own worktree and its findings feed part 8.

The features, from `docs/plans/03-feature-scope.md` (Phase 2) and the 0.3.0 milestone:

- Dialects and constraints: SQL Server (DB-01's later piece, CO-07), DB-02 MariaDB listed, DB-09 schemas, DB-10 SQLite, DB-11 MariaDB as its own dialect, CO-20 CHECK constraints.
- Import: IM-01's GitHub source, IM-08 to IM-14, CV-06 (imported tables land as one block), TL-01 SQL formatter.
- Export: EX-03 Laravel, EX-04 Blueprint, EX-05 Adonis, EX-09 data dictionary PDF, EX-10 Markdown for AI, EX-11 the full export list.
- Docs site: DC-01 to DC-07, CO-16 (copy a link to a column).
- Sharing: SH-01 to SH-04, DM-09.
- Playground: PG-01 to PG-07 (server mode's `/draw`).
- Version history and panels: VH-01 to VH-06, VH-08, NV-04 right panel, NV-08 help docs search and diagram switching.
- Code mode: CM-01 to CM-12 (`05-code-mode.md`, D15).

The work is nine parts, one area each. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue phase-2-criteria part N from docs/plans/tasks/phase-2-criteria/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/phase-2-criteria` (beside `worktrees/dbml-rs-spike`, which changes no file this task does) | 2026-12-19 |
| Branch | `docs/phase-2-criteria` from `origin/develop` at `6227e650`; each part pulls it first | 2026-12-19 |
| Commits | `docs:[#842] summary` | 2026-12-19 |
| Pull request | #852 (draft; part 9 marks it ready) | 2026-12-19 |
| CI | every part | 2026-12-19 |
| Issues | #842 (PLAN-06, the task, milestone 0.3.0, created by the roadmap sync); part sub-issues #843 to #851 (label `part`) | 2026-12-19 |
| Criteria | written here, none ticked: every new criterion is `- [ ]` | 2026-12-19 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (commits, CI, end report line). This task changes docs only: no CHANGELOG line, nothing in `apps/`, `website/`, `crates/` or `packages/`, and `docs/wiki/` stays as it is.
- Commit only to `docs/phase-2-criteria`, push only to it, after every commit, with this README's Status and Handoff staged in the commit that ends the part. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 55 runs) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): RL-09.2, SE-10.1, SE-04.1, WS-02.3, PG-11.2, and `rust (macos-latest)` cancelled waiting for a runner.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Criteria follow `docs/plans/acceptance/README.md`: a `## <ID> <name>` heading, a `Phase 2.` line with a plan link, then `- [ ] <ID>.<n> ...` items, each one testable by an automated test that runs in CI (Rust `// AC: <ID>.<n>`, Vitest or Playwright `test("<ID>.<n> ...")`). One behavior per criterion; say what a test can check (a status code, a file, a count, a message, a pixel comparison), not a feeling. IDs never change; new numbers only.
- Never add a criterion to a Phase 0, Phase 1 or Phase 1b feature (they are complete and are Accepted at the first beta, owner 2026-12-11); a Phase 2 piece of such a feature (DB-01's SQL Server, IM-01's GitHub source, DM-04, EX-01 and the like) goes under a Phase 2 feature, or under a new ID added to the inventory's section 30 first, and the part records which in Decisions (as D40 and D41 of the archived `phase-1b-criteria` did).
- Write only the Phase 2 part of a feature. Where the inventory line names something a later phase brings (teams, real-time, discussions, proposals, AI, the REST API, MCP), leave it out and add one line under the criteria: `Later: <what> (<phase>, <feature ID>).` Never add plans, tiers or limits that gate a feature (AGENTS.md: all features free; optional limits are admin settings, off by default).
- Both modes: say in each feature which mode it covers, from the Deployment modes table of `03-feature-scope.md` (static mode keeps local versions, URL-encoded share links and a local docs view; server mode has the shared, public and embeddable forms). Self-host means the Docker image with every feature (owner, 2026-12-12).
- Where the design preview (`/d/online-shop`) shows a behavior, the criterion matches it; for screens the preview does not have, follow `11-ui-architecture.md` and the app's existing components, and say in the criterion that the design preview gets the screen first for the owner's look (the owner approves every preview change).
- A decision the part has to make: take the recommended option, record it in Decisions with its reason, and keep going (owner, 2026-12-11). Plan changes go into the relevant `docs/plans/` doc in the same part (`04-decisions.md`, `03-feature-scope.md`, `02-feature-inventory.md`, `05-code-mode.md`, `10-architecture.md`, `11-ui-architecture.md`).
- Each part adds its own features' rows to the status table in `acceptance/README.md` (status `Not started`) and updates the status line counts, since `bun scripts/acceptance.ts` fails while a section has no row; a new acceptance file (`04-code-mode.md`, `05-sharing-teams.md`) is created by the first part that needs it, with the header the other files have.
- Human-readable names, never name other diagram products, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/phase-2-criteria/`. Before committing run `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check` (both must pass), `bun scripts/ci/no-em-dash.ts` and `bun scripts/ci/links.ts`.

## Shared result files

None beyond the acceptance files and the plan docs each part names. Handoff carries the criteria count each part added, so part 9 can check the totals.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-dialects-and-constraints.md` | opus | #843 | SQL Server, DB-02, DB-09, DB-10, DB-11, CO-07, CO-20 criteria in `01-canvas-editor.md` |
| 2 | `part-02-import-and-formatter.md` | opus | #844 | IM-01's GitHub source, IM-08 to IM-14, CV-06, TL-01 criteria |
| 3 | `part-03-export-formats.md` | opus | #845 | EX-03, EX-04, EX-05, EX-09, EX-10, EX-11 criteria in `03-import-export.md` |
| 4 | `part-04-docs-site.md` | opus | #846 | DC-01 to DC-07 and CO-16 criteria |
| 5 | `part-05-sharing.md` | opus | #847 | SH-01 to SH-04 in a new `05-sharing-teams.md`, DM-09 in `02-diagrams-and-storage.md` |
| 6 | `part-06-playground.md` | opus | #848 | PG-01 to PG-07 criteria in `02-diagrams-and-storage.md` |
| 7 | `part-07-version-history-and-panels.md` | opus | #849 | VH-01 to VH-06, VH-08, NV-04, NV-08 criteria |
| 8 | `part-08-code-mode.md` | opus | #850 | CM-01 to CM-12 in a new `04-code-mode.md`, from spike #308's findings and D15 |
| 9 | `part-09-status-and-checks.md` | sonnet | #851 | The status table rows and counts, the checks, the pull request description, ready |

## Status

- [x] Plan drafted 2026-12-19.
- [x] Part 1 Dialects and constraints (2026-12-19)
- [x] Part 2 Import and the SQL formatter (2026-12-19)
- [x] Part 3 Export formats (2026-12-19)
- [x] Part 4 Docs site (2026-12-19)
- [x] Part 5 Sharing (2026-12-19)
- [x] Part 6 Playground (2026-12-19)
- [ ] Part 7 Version history and panels
- [ ] Part 8 Code mode
- [ ] Part 9 Status table, counts, ready

## Decisions

- D1 (2026-12-19, adviser): a planning task PLAN-06 (#842) in `scripts/roadmap/config.ts`, created by the roadmap sync, as PLAN-05 was for Phase 1b. Reason: the commits need an issue, and task issues live in the sync's config.
- D2 (2026-12-19, adviser): Phase 2 starts while the owner's first beta (DR-04.2) waits, as Phase 1b did (owner 2026-12-19: "continue the building"). Reason: every Phase 1 and Phase 1b criterion but DR-04.2 is ticked, and criteria come before building.
- D3 (2026-12-19, adviser): one area per part, code mode last before the checks so spike #308's findings are in. Reason: each part writes about 6 to 12 features' criteria; code mode's parser choice depends on the spike.
- D4 (2026-12-19, adviser): parts 1 to 8 on Opus, part 9 on Sonnet. Reason: writing testable criteria and making decisions is judgment; part 9 is counting and checks with exact steps.
- D5 (2026-12-19, adviser): later-phase pieces of a Phase 2 feature get a `Later:` line, not criteria. Reason: criteria for Phase 3 and 4 work would sit unticked through 0.3.0 and block its acceptance; the line keeps them on record.
- D6 (2026-12-19, part 1): SQL Server as a diagram dialect is a new feature, `DB-15 SQL Server as a diagram dialect`, in the inventory's section 30 and the Phase 2 Databases line of `03-feature-scope.md` (in place of DB-01 there), with Azure SQL as its hosted variant. Reason: DB-01 is a Phase 1 feature and takes no new criterion; DB-12 and DB-13 are later features, so 15 is the next free number. Its issue comes from the adviser's sync at the fold.
- D7 (2026-12-19, part 1): DB-02 is the listing (dialect choices, `?driver=mariadb`, detection from `mariadb-dump` output); DB-11 is the behavior (its own type catalog with `uuid`, `inet4`, `inet6`, its own SQL writer and import, conversion to MySQL and PostgreSQL). Reason: the core already has `Dialect::Mariadb` reading MySQL's lists, so listing can ship before the differences.
- D8 (2026-12-19, part 1): no file format change for this part. Reason: format version 6 already has the `sqlite` dialect, `schema.schemas` and `schema_id`, `column.identity` and `checks` on columns and tables; `06-data-model.md` only gains a note on the Phase 2 type catalogs (SQL Server's `max` length is a string param, SQLite affinity).
- D9 (2026-12-19, part 1): schemas on MySQL, MariaDB and SQLite stay in the file but are hidden, exported without a schema and listed in the Issues panel (DB-09.7). Reason: changing the dialect back restores them, and nothing is lost silently.
- D10 (2026-12-19, part 1): converting enum columns to SQLite or SQL Server gives a text column with a check `IN (...)` of the values (DB-10.8, DB-15.9). Reason: neither has enum types, and the check keeps the values enforced; CHECK constraints are in the same phase (CO-20).
- D11 (2026-12-19, part 1): a column rename rewrites the name in the table's check expressions (CO-20.6). Reason: checks are text, and a stale name would export SQL the database refuses.
- D12 (2026-12-19, part 1): each new dialect's SQL export is proven on the real database in the CI `sql` job (new matrix entries for MariaDB, SQL Server and SQLite). Reason: the Phase 1 dialects are proven the same way (`ci.yml`, job `sql`, `sql-on-databases.test.ts`).
- D13 (2026-12-19, part 2): the GitHub source is a new feature, `IM-16 Import from GitHub`, in the inventory's section 30 and the Phase 2 Import line of `03-feature-scope.md`, not IM-15 as the part file suggested: IM-15 is already the Phase 5 credential-free import. The browser fetches from `raw.githubusercontent.com` with the `HEAD` ref in both modes, never through the server and never through the GitHub API (60 requests an hour without a token). Checked 2026-12-19: both `raw.githubusercontent.com` and `api.github.com` send `access-control-allow-origin: *`, and `HEAD` resolves to the default branch. Private repositories are a Later line under PG-15 (Phase 5, GitHub connection). Reason: IM-01 is Phase 1 and takes no criterion; a browser fetch keeps static mode complete and gives the server no outbound request to guard. Its issue comes from the adviser's sync at the fold.
- D14 (2026-12-19, part 2): DBML import (IM-09) reads everything code mode reads and the model holds (many-to-many, composite refs, expression indexes, `headercolor`, checks, records); only Phase 5 DBML is skipped and logged. The inventory's IM-09 skip list and IM-10's (expression indexes) are reworded. Reason: one parser serves both (D15), and the model has `many_to_many`, composite ends, expression index parts, table colors and records (`06-data-model.md`).
- D15 (2026-12-19, part 2): the quick tools pages (IM-12) and the SQL formatter (TL-01) are app routes in both builds, `/tools`, `/tools/sql-to-diagram`, `/tools/dbml-to-diagram` and `/tools/sql-formatter`, without signing in; Create diagram makes a local diagram in static mode and a draft in server mode, as a `#ddl=` link does. Added to the Routes table and folder tree of `11-ui-architecture.md`. Reason: the core reads and formats in the browser in both modes, and the website stays docs only.
- D16 (2026-12-19, part 2): the SQL formatter is our own, in the core over sqlparser's tokenizer, built into `import.wasm`; a row in D3 of `04-decisions.md`. Reason: sqlparser's `Display` drops comments; the `sqlformat` crate (0.5.1, MIT or Apache-2.0) lacks data type, function and identifier case, AND and OR placement and semicolon placement, which TL-01 lists. TL-01.4 proves the output keeps every token.
- D17 (2026-12-19, part 2): IM-11's Phase 2 piece is importing a `.dbts.json` into a diagram that has objects (new ids, name clashes for groups and enums too, the layout moved by one offset, types converted as DB-14 does, the file's settings not applied). Reason: Phase 1 already proves detection and the round trip into an empty diagram (IM-02.1, EX-06.1).
- D18 (2026-12-19, part 2): IM-08 is the import dialog's help with copyable commands, plus a fixture for each command's output that no other criterion covers; `mariadb-dump` and `sqlite3 .schema` join the inventory's list for the Phase 2 dialects. Reason: user docs wait for 1.0.0, and a listed command is only useful if its output imports.
- D19 (2026-12-19, part 2): CV-06's placement rule is the first side of right, below, left and above the linked tables where the block overlaps nothing, at the layout gap; with no link, right of the whole diagram as IM-05.6 does. Reason: a fixed order makes the position testable, and right first matches Phase 1.
- D20 (2026-12-19, part 3): EX-09 is the PDF's place in the export dialog (format, file name, scope, written in the browser); DC-05 (part 4) owns its pages and look. Reason: the adviser's recommendation; one owner per behavior keeps the criteria from repeating each other.
- D21 (2026-12-19, part 3): AdonisJS migrations target AdonisJS 7 (default) and 6, not 5 and 4 (EX-05.2); the inventory's EX-05 line is reworded. The design preview's version choice (AdonisJS 5 and 4) changes first with the owner's approval. Reason: endoflife.date (checked 2026-12-19) has 5 at end of life since 2023-02-20 and 6 and 7 maintained; 7 was released 2026-02-25, and both use Lucid's `BaseSchema` (its `make:migration` stub checked the same day).
- D22 (2026-12-19, part 3): the framework exports (EX-03, EX-04, EX-05) are proven by running them in CI, as EX-02.2 proves SQL: a Laravel 13 app (Blueprint 2, which needs Laravel 12 or later, checked on Packagist 2026-12-19) and AdonisJS 6 and 7 apps, pinned in one config list, run the golden files on the database of each fixture's dialect, roll them back, and the schema they made is dumped and imported again to compare with the fixture. Reason: golden files only prove the text is stable; only running it proves it works. The building task adds the CI job (path filtered like the `sql` job) and runs the required checks sync.
- D23 (2026-12-19, part 3): Laravel and AdonisJS migrations are ordered so each table comes after the tables it references, with each table's foreign keys in its own file, and foreign keys in a cycle go into a last `add_foreign_keys` migration; the preview's note (foreign key checks off and on again) stays true for each migration. Reason: PostgreSQL refuses a foreign key to a table that does not exist yet even with checks off, and a file per table with its own keys is what framework users expect. The inventory's EX-03 line is reworded.
- D24 (2026-12-19, part 3): EX-11 follows the design preview: all five SQL dialects are always listed, and one other than the diagram's says "Switch its dialect to export" in place of Download; the inventory's EX-11 line (SQLite and MariaDB only with those dialects) is reworded and the Data dictionary PDF added. Reason: the preview wins over the inventory (AGENTS.md, design preview parity).
- D25 (2026-12-19, part 3): Markdown for AI writes no layout (no positions, colors or sizes) in a fixed order, and a foreign key to a table outside the scope keeps its target marked "(not in this export)". Reason: the same schema always gives the same text, and the target still tells the reader what the column means; AI-10 (Phase 4) reuses the writer.
- D26 (2026-12-19, part 4): the docs view's routes are `/d/<id>/docs`, `/d/<id>/docs/<table>` and `/d/<id>/docs/<schema>/<table>` in both builds (Routes table and folder tree of `11-ui-architecture.md`). From the editor it opens in the same tab and core session, so it shows unsaved changes (DC-01.3); opened on its own it reads the saved document (browser storage in static mode, without PG-08.6's tab lock; the server's last save in server mode, DC-01.4). Reason: "always in sync" needs the open document, and a second reader must not take the editor's lock.
- D27 (2026-12-19, part 4): one column link form for DC-04 and CO-16, `<app url>/d/<id>/docs/<table path>#column-<column>`, by name, not by id; a link to a renamed or deleted table or column opens with a message and the search (DC-02.5, DC-04.2). Reason: readable links are what people paste into pull requests and chats; a stale link still lands somewhere useful.
- D28 (2026-12-19, part 4): the data dictionary PDF is A4 portrait (EX-09 gives it no options): a cover page, a contents page, then each table from a new page, text as text with embedded fonts and internal links (DC-05.1 to DC-05.3); the writer is a lazily loaded chunk with its own `pdf` budget, and the overview and search a `docs` budget, both new in `performance-budgets.json`, set by the building task from CI measurements. The PDF library is the building task's choice (written in the browser, AGPL-compatible license). Reason: a fixed page size keeps the page count testable, and the writer must not grow the app's bundle (PF-03.1).
- D29 (2026-12-19, part 4): the docs open from a Docs button in the top bar beside the view switch, View > Docs and the canvas table menu's View docs (DC-07); the docs view has Show on canvas for tables (DC-07.3) and columns (CO-16.2), and its Ctrl/Cmd+K is its own search, as the editor's command palette is not on the docs routes (DC-03.1). CO-16's menu item is in the column's More actions menu in the Tables list, the column menu the design preview has (the canvas has no column menu). Reason: the inventory's "navbar Docs" and "right-click table > View docs", placed where the app's menus already are.
- D30 (2026-12-19, part 4): the docs embed is `/embed/<share id>/docs`, the form part 5's SH-03 gives the canvas embed, with SH-03's headers; an open server mode docs page takes a save the way SH-03's embeds update (DC-01.4, DC-06.3). Reason: one embed route form and one update rule; part 5 decides both for SH-03.
- D31 (2026-12-19, part 5): a public diagram is read through a share id (16 random bytes, 22 URL-safe characters, not the UUIDv7 diagram id): the shared view `/s/<share id>`, its docs `/s/<share id>/docs`, the embed `/embed/<share id>` and the API `GET /api/shared/{share_id}`; `/d/<id>` and `/api/diagrams/` keep SV-04 and SV-06 exactly. Going private drops the share id; going public again or New link gives a new one. Recorded as D21 in `04-decisions.md`; DC-06.1 (public docs at `/s/<share id>/docs`) and DC-06.2 (`/d/<id>/docs` answers as the editor, public or not) are reworded to match, both unticked and written in this task. Reason: the adviser's recommendation; old links can be revoked, and public access cannot weaken the owner's guards.
- D32 (2026-12-19, part 5): the shared view and embeds pick up saves by polling `GET /api/shared/{share_id}` every 30 seconds while visible and at once when shown again, with `If-None-Match` answered 304 (SH-03.6); the docs view opened on its own (DC-01.4) follows the same rule. Reason: no real-time before Phase 3 (RT-01), and a conditional GET works behind every proxy.
- D33 (2026-12-19, part 5): framing headers are new (the server sends only SV-01.12's two headers today): `/embed/` pages send `frame-ancestors *` and no `X-Frame-Options`; every other page `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN` (SH-03.3); shared pages and `/api/shared/` answers send `X-Robots-Tag: noindex` (SH-01.7). Reason: any site may embed, nothing else may be framed by another site, and "anyone with the link" is not "listed by search engines".
- D34 (2026-12-19, part 5): SH-04's Phase 2 piece is Share > Copy as Markdown (a link, and an image with a link) plus a PNG of the whole diagram that the editor writes with EX-07's writer on each save of a public diagram and uploads (`PUT .../share-image`, served at `/api/shared/<share id>/image.png`); retrieval through the REST API and MCP is a Later line (Phase 4, AP and MC). Reason: the server draws nothing, and an uploaded SVG served from our origin could run script; PNG renders in every Markdown host.
- D35 (2026-12-19, part 5): Share in the top bar is a menu (Manage access, Copy link, Copy as Markdown, Embed); Manage access in Phase 2 is Private or Public, the link and New link, with inviting people a Later line (Phase 3, TM-01, TM-03, TM-04). DM-05's Later line (view access) is SH-02.5, and DM-11's Later line (the card's Public or Private badge) is DM-09.3; the editor's badge shows for public diagrams only, as the inventory says. Reason: the inventory's "Share > Manage access" and "Share > Embed", with no teams before Phase 3.
- D36 (2026-12-19, part 6): server mode serves the static build's diagram list and editor at `/draw` and `/draw/d/<id>` without signing in, on browser storage, saving as static mode does (PG-01); nothing reaches the server unless the user makes a snapshot or saves to an account. Recorded as D22 in `04-decisions.md`, with `/draw` and `/snapshot/[snapshotId]` in the Routes table and folder tree of `11-ui-architecture.md`. Reason: one playground for both builds, and a signed-out visitor stores nothing on the instance by drawing.
- D37 (2026-12-19, part 6): three instance settings, each limit off by default: `playground_open` (on; off closes `/draw` and new snapshots, PG-01.5), `playground_table_cap` (none, PG-02) and `snapshot_expiry` (off, PG-05). The signed-out pages read a new `GET /api/playground` (`open`, `table_cap`), so SV-05 (Phase 1b, ticked) gets no new criterion and SV-05.7's answer stays as written; the settings sit in the PG criteria. Reason: the rules forbid criteria on Phase 1b features, and a self-hosted operator can close anonymous use.
- D38 (2026-12-19, part 6): `#patch=` carries `{ "ops": [...] }`, the core's own `apply` operations with ids the link chooses, which the core replaces with new ids (PG-04.3); the published contract stays Later (AL-03, Phase 4). A link always opens a new diagram and its hash is removed once read; signed out on a server's `/` it opens on `/draw` (PG-04.4, PG-04.5). Reason: no second patch language to build, and groups and notes come for free.
- D39 (2026-12-19, part 6): static mode's snapshot link is `#snapshot=<data>`, the `.dbts.json` compressed with `deflate-raw` in base64url, at most 64000 characters, a larger diagram sent as a file (PG-07.1, PG-07.2); each browser's URL limit is (verify) for the building task. Server mode stores the copy with `POST /api/snapshots` without a session under a snapshot id like D31's share id, at `/snapshot/<snapshot id>`, guarded by the core reading the document, SV-05.8's body limit and 30 snapshots an hour per client address (PG-07.3). Reason: a static link needs no server, and an anonymous write on a self-hosted server needs a guard.
- D40 (2026-12-19, part 6): PG-05's expiry dates are stored for every snapshot from the start (30 days, then a year from each opening) and enforced only while `snapshot_expiry` is on; an expired snapshot answers 410 `snapshot_expired` and its document is deleted (PG-05.2 to PG-05.4). Save to account (PG-03) posts under the diagram's own id, a new id on 409, and removes the browser copy. The inventory's PG-01, PG-04, PG-05 and PG-07 lines are reworded to match. Reason: turning the setting on later must apply to old snapshots, and a move should leave one copy.

## Handoff

- Done: part 6. 31 unticked criteria for 7 Phase 2 features in `docs/plans/acceptance/02-diagrams-and-storage.md`, before PG-08: PG-01 Server playground without an account (5), PG-02 Optional table cap in the playground (4), PG-03 Save a playground diagram to an account (4, Later: teams), PG-04 Open a diagram from a link (6, Later: AL-01 and AL-03), PG-05 Optional expiry for snapshot links (4), PG-06 Imports without an account (2), PG-07 Snapshot links without an account (6). Status rows `Not started` before PG-08 and the counts line (0 / 220 features, 542 / 761 criteria) in `acceptance/README.md`. Plan docs: D22 Playground and snapshot links in `04-decisions.md`; `11-ui-architecture.md` routes rows for `/draw`, the hash links, `#snapshot=` and `/snapshot/[snapshotId]`, and `draw/`, `snapshot/` and `features/playground/` in the folder tree; `06-data-model.md` meta list gains playground snapshots; the inventory's PG-01, PG-04, PG-05 and PG-07 lines reworded.
- Left: parts 7 to 9.
- Decisions: D6 to D12 (part 1), D13 to D19 (part 2), D20 to D25 (part 3), D26 to D30 (part 4), D31 to D35 (part 5), D36 to D40 (part 6).
- Files: `docs/plans/acceptance/02-diagrams-and-storage.md`, `docs/plans/acceptance/05-sharing-teams.md`, `docs/plans/acceptance/03-import-export.md`, `docs/plans/acceptance/README.md`, `docs/plans/02-feature-inventory.md`, `docs/plans/04-decisions.md`, `docs/plans/06-data-model.md`, `docs/plans/11-ui-architecture.md`, this README.
- Criteria count so far: 217 (part 1: 45, part 2: 50, part 3: 30, part 4: 30, part 5: 31, part 6: 31); new feature IDs DB-15 and IM-16.
- Checks: `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts` and `bun scripts/ci/links.ts` pass. CI on the part's commit `213f0f17`: all 55 check runs pass, CodeQL's `Analyze (rust)`, `Analyze (javascript-typescript)` and `Analyze (actions)` included, so the CodeQL gap from part 5's outage is closed.
- For later parts: part 7: static mode's local versions are VH's; a snapshot link (PG-07) is not a version, and a version is not shared through `/snapshot/`; VH-06 reads through the share id (D31). NV-04's right panel is not an export and not the docs view. Part 8: `#dbml=` links (PG-04.2) read through IM-09's parser, so CM criteria on the parser cover them too; CM criteria cover IM-09's parser (D14), EX-11.2 points to CM-10, CO-20 points to code mode for DBML checks. Part 9: the README Status line now reads 0 / 220 features and 542 / 761 criteria. Earlier notes still hold: DB-11.2 and DB-15.7's images, IM-10.1's Mastodon counts and EX-05.1's timestamp form are (verify) for the building task; the performance job gains `docs` and `pdf` budgets when built (D28); each browser's URL length limit for PG-07.2's 64000 characters is (verify) (D39). The roadmap sync may update the PG-01, PG-04, PG-05 and PG-07 issue bodies from the reworded inventory lines.
- For the owner (through the adviser, not blocking): the design preview's AdonisJS version choice still offers AdonisJS 5 and 4; EX-05.2 asks for 7 and 6 (D21 of this plan's part 3), a preview change that needs the owner's approval. New screens the design preview gets first for the owner's look: the docs view and its entry points (part 4); the Share menu, Manage access, Embed and Copy as Markdown dialogs, the shared view `/s/<share id>`, the embed's bar and the Public badge (part 5); and now Save to account, the snapshot link dialog and the snapshot view `/snapshot/<id>` (part 6). Anonymous snapshots on a server are on by default (`playground_open`), guarded by a rate limit; the owner may prefer them off by default on instances with sign-up closed (D37).
- Open questions: none.
