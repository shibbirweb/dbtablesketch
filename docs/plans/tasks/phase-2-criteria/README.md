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
- [ ] Part 5 Sharing
- [ ] Part 6 Playground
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

## Handoff

- Done: part 4. 30 unticked criteria for 8 Phase 2 features: in `docs/plans/acceptance/03-import-export.md`, between EX-12 and TL-01, DC-01 Docs view per diagram (6), DC-02 One page per table (5), DC-03 Search and follow foreign keys (3), DC-04 Copy a link to a column (2), DC-05 Data dictionary PDF (5), DC-06 Public and private docs (4, one `Later:` line for TM-03, TM-04 and RT-01), DC-07 Open the docs from the editor (3); in `01-canvas-editor.md`, between CO-15 and CO-17, CO-16 Copy a link to a column (2). Status rows `Not started` (DC between EX-12 and TL-01, CO-16 between CO-15 and CO-17) and the counts line (0 / 208 features, 542 / 699 criteria) in `acceptance/README.md`. `11-ui-architecture.md`: the docs routes row, `d/[id]/docs/` and `features/docs/` in the folder tree, Docs in the top bar line.
- Left: parts 5 to 9.
- Decisions: D6 to D12 (part 1), D13 to D19 (part 2), D20 to D25 (part 3), D26 to D30 (part 4).
- Files: `docs/plans/acceptance/03-import-export.md`, `docs/plans/acceptance/01-canvas-editor.md`, `docs/plans/acceptance/README.md`, `docs/plans/11-ui-architecture.md`, this README.
- Criteria count so far: 155 (part 1: 45, part 2: 50, part 3: 30, part 4: 30); new feature IDs DB-15 and IM-16.
- For later parts: part 5's SH-03 sets the embed route (`/embed/<share id>`), its headers and how an embed takes a save; DC-06.3 adds `/embed/<share id>/docs` in that form and DC-01.4 reuses the update rule (D30), so SH-03 should say both apply to the docs embed. SH-01's public read-only view is where DC-06.1's Back to diagram goes for viewers. DC-06.2 extends SV-06's 404 for another user's private diagram to the docs routes. Part 7: NV-04's right panel is not an export and not the docs view. Part 9: the README Status line now reads 0 / 208 features and 542 / 699 criteria; the performance job gains `docs` and `pdf` budgets when built (D28). Earlier notes still hold: part 6's PG-04 `#gh=` and PG-06 point to IM-16, `#ddl=` drafts are what IM-12.3 reuses; part 8's CM criteria cover IM-09's parser (D14), EX-11.2 points to CM-10, CO-20 points to code mode for DBML checks; DB-11.2 and DB-15.7's images, IM-10.1's Mastodon counts and EX-05.1's timestamp form are (verify) for the building task.
- For the owner (through the adviser, not blocking): the design preview's AdonisJS version choice still offers AdonisJS 5 and 4; EX-05.2 asks for 7 and 6 (D21), a preview change that needs the owner's approval. The docs view, its Docs button, View > Docs, View docs and Copy link to column are new screens and items the design preview gets first for the owner's look.
- Open questions: none.
