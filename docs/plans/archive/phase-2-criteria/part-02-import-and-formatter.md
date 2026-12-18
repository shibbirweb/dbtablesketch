# Part 2: import and the SQL formatter

## Goal

`docs/plans/acceptance/03-import-export.md` has numbered, testable Phase 2 criteria for the GitHub import source, IM-08 to IM-14 and TL-01, and `01-canvas-editor.md` has CV-06, with `Later:` lines and status rows.

## Read first

- `README.md` (rules, D1 to D5, and the Decisions earlier parts added) and the Handoff.
- `docs/plans/acceptance/README.md` lines 95 to 110 (the status line) and the status table rows of the file you write in.
- `docs/plans/03-feature-scope.md` lines 13 to 37 (modes) and 116 to 139 (Phase 2).
- `docs/plans/acceptance/03-import-export.md`: the header and the criteria of `## IM-01` to `## IM-07` (grep `^## IM-`): what Phase 1 import already proves (paste, upload, detection, name clash, the log, SQL DDL), so new criteria point to them.
- `docs/plans/02-feature-inventory.md` lines 316 to 349 (import), 545 to 550 (tools), 25 to 30 (CV-06), 297 to 315 (PG-04 and PG-06 name the GitHub source too).
- `docs/plans/04-decisions.md` D3 (grep `DBML parser`, `sqlparser`) and `docs/plans/05-code-mode.md` lines 55 to 75 (the DBML parser lives in the Rust core; part 8 decides which parser after spike #308).
- `apps/web/src/lib/features/` folder list and the import dialog's file (grep `ImportDialog` or `import-dialog`): the Phase 1 import dialog that IM-14 grows from.

## Known facts

- (2026-12-19, adviser) IM-01 (Phase 1, ticked) has paste and upload; its GitHub source is Phase 2. Rule: no criterion goes into IM-01. Recommended: a new feature `IM-15 Import from GitHub` in the inventory's section 30 and the Phase 2 Import line of `03-feature-scope.md` (repo URL or file URL, the four known schema paths, public repositories from the browser in static mode, verify GitHub's CORS for `raw.githubusercontent.com` and the contents API; private repositories in server mode only if an admin-configured token exists, else a Later line). Record it.
- (2026-12-19, adviser) IM-09 DBML import and code mode (part 8) share one DBML parser. Write IM-09's criteria on behavior (what is read, what is skipped and logged, errors with line and column) without naming the parser, and say the parser is code mode's (D15).
- (2026-12-19, adviser) IM-12 quick tools pages: decide where they live (recommended: app routes in both builds, `/tools/sql-to-diagram` and `/tools/dbml-to-diagram`, that open the editor with the result; check `11-ui-architecture.md` routes) and record it.
- (2026-12-19, adviser) TL-01 SQL formatter: in the browser, every option the inventory lists, a fixture per dialect with expected output, "Turn this into a diagram" opens the import with the text. Decide the formatter (recommended: a Rust formatter in the core, or `sqlparser`'s display if it keeps comments; verify) and record it; a dependency must be AGPL compatible.
- (2026-12-19, adviser) CV-06: tables from an import (and later AI, a Later line) are placed as one block beside the tables they link to, not at the origin; a test can check the new tables' bounding box against the linked tables' and that no new table overlaps an old one.
- (2026-12-19, adviser) IM-08 is documentation: the import dialog's help shows each dump command (a test checks the text); the user docs wait for 1.0.0 (docs at stable release), so write IM-08 about the in-app help.

## Code

Files: `docs/plans/acceptance/03-import-export.md`, `01-canvas-editor.md` (CV-06), `acceptance/README.md`, `02-feature-inventory.md` and `03-feature-scope.md` for IM-15 if taken, `11-ui-architecture.md` for the tools routes, this plan's README.

1. Sections in ID order: IM-08 to IM-14 after IM-07, IM-15 after them, TL-01 at the end of the file's area order; CV-06 in the CV block of `01-canvas-editor.md`.
2. Each feature: about 3 to 8 criteria from the inventory line and the facts above, proven by Rust core tests on fixtures (each format's importer: a fixture file per case, counts of tables, columns, relationships, indexes, skipped items with their log lines), Vitest and Playwright on both canvases.
3. IM-10 Rails `schema.rb`: a real `schema.rb` fixture from a public Rails app (license noted), every construct the inventory lists, the skipped ones logged.
4. IM-14 multi-step modal: source, options, log as steps; Back keeps choices; the design preview gets the modal first (Rules).
5. Status rows and counts; Decisions; checks from the Rules.

## Steps

1. `git pull` on `docs/phase-2-criteria`.
2. Follow the Code section.
3. Commit (`docs:[#842] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the files have the features with unticked, numbered criteria and their Later lines, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only docs (and the roadmap files if the part added a feature ID).
- Tick this part in README Status and rewrite README Handoff (criteria added, by ID, and the count).
