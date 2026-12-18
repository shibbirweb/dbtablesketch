# Part 3: export formats

## Goal

`docs/plans/acceptance/03-import-export.md` has numbered, testable Phase 2 criteria for EX-03 (Laravel migrations), EX-04 (Laravel Blueprint), EX-05 (AdonisJS), EX-09 (data dictionary PDF), EX-10 (Markdown for AI) and EX-11 (the export dialog's formats), with `Later:` lines and status rows.

## Read first

- `README.md` (rules, D1 to D5, and the Decisions earlier parts added) and the Handoff.
- `docs/plans/acceptance/README.md` lines 95 to 110 (the status line) and the status table rows of the file you write in.
- `docs/plans/03-feature-scope.md` lines 13 to 37 (modes) and 116 to 139 (Phase 2).
- `docs/plans/acceptance/03-import-export.md`: the criteria of `## EX-01` to `## EX-08` (grep `^## EX-`): the scope-first dialog, SQL, JSON, image and SVG exports Phase 1 proves.
- `docs/plans/02-feature-inventory.md` lines 350 to 377 (export), 378 to 387 (docs, DC-05 is the PDF), and grep `AI-10` (the Markdown for AI format).
- `crates/dbtablesketch-core/src/export/` file list and `export_requests.rs` lines 1 to 60 (how a format is a registry entry: new formats are new types in a registry, AGENTS.md).
- `docs/plans/04-decisions.md` D3 (grep `PDF`: the browser renders images and the docs PDF).

## Known facts

- (2026-12-19, adviser) EX-09 and DC-05 are the same PDF. Recommended: DC-05 (part 4) owns the PDF's content and look; EX-09 owns its place in the export dialog (scope, file name, the download) and points to DC-05. Record it.
- (2026-12-19, adviser) EX-03, EX-04, EX-05 are code generators: each one is a core exporter with golden output files per fixture (the online shop in each dialect), and CI proves the output runs: Laravel migrations with `php artisan migrate` against MySQL and PostgreSQL service containers, Adonis migrations with its migration runner (verify which Adonis versions are still maintained; the inventory says v4 and v5, check whether v6 replaced them and record the choice). If running them in CI is too heavy, say what the test checks instead and record why.
- (2026-12-19, adviser) EX-11 lists the formats per dialect: SQLite and MariaDB appear only with those dialects (part 1's DB-10, DB-11), DBML is CM-10 (part 8; point to it), Rails and Prisma are Phase 5 (a Later line).
- (2026-12-19, adviser) EX-10 Markdown for AI: tables, columns with types and constraints, relationships, comments, enums, groups and notes, in a stable order; golden file per fixture. AI-10 (Phase 4) may reuse it: a Later line for anything AI-only.
- (2026-12-19, adviser) Every export honours EX-01's scope (whole diagram, selected tables, a group); each format gets one criterion for a subset export.

## Code

Files: `docs/plans/acceptance/03-import-export.md`, `acceptance/README.md`, the inventory where a decision rewords a line, this plan's README.

1. Sections in ID order after EX-08.
2. Each feature about 3 to 7 criteria: output shape (file names, one class per table, foreign keys after tables or disabled checks), golden files, the run-in-CI proof, the subset export, the dialog entry.
3. Status rows and counts; Decisions; checks from the Rules.

## Steps

1. `git pull` on `docs/phase-2-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#842] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the file has the six features with unticked, numbered criteria and their Later lines, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs (and the roadmap files if the part added a feature ID).
- Tick this part in README Status and rewrite README Handoff (criteria added, by ID, and the count).
