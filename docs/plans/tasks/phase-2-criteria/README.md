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
- [ ] Part 2 Import and the SQL formatter
- [ ] Part 3 Export formats
- [ ] Part 4 Docs site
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

## Handoff

- Done: part 1. 45 unticked criteria for 7 Phase 2 features in `docs/plans/acceptance/01-canvas-editor.md`: CO-07 Identity (6), CO-20 CHECK constraints (7), DB-02 MariaDB listed as supported (4), DB-09 Schemas (7), DB-10 SQLite (8), DB-11 MariaDB as its own dialect (4), DB-15 SQL Server as a diagram dialect (9, new ID, one `Later:` line for AP-08). Status rows `Not started` and the counts line (0 / 184 features, 542 / 589 criteria) in `acceptance/README.md`. DB-15 added to the inventory's section 30 and the Phase 2 line of `03-feature-scope.md`; DB-01, DB-02 and DB-11 inventory lines reworded; the type catalog note in `06-data-model.md`.
- Left: parts 2 to 9.
- Decisions: D6 to D12 (part 1).
- Files: `docs/plans/acceptance/01-canvas-editor.md`, `docs/plans/acceptance/README.md`, `docs/plans/02-feature-inventory.md`, `docs/plans/03-feature-scope.md`, `docs/plans/06-data-model.md`, this README.
- Criteria count so far: 45 (part 1).
- For later parts: CO-20 points to code mode for DBML `check:` and `checks { }` (part 8 writes those in `04-code-mode.md`). DB-11.2 and DB-15.7 mark the MariaDB 11.8 and SQL Server 2022 images (verify); the building task checks them.
- Open questions: none.
