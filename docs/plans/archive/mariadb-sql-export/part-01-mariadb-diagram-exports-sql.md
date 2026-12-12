# Part 1: A MariaDB diagram exports SQL

## Goal

A diagram in the MariaDB dialect offers and writes the MySQL and MariaDB SQL formats in the real editor's export dialog, as a MySQL diagram does, with a test naming EX-01.1, the CHANGELOG line and the pull request ready.

## Read first

- `README.md` (rules, D2) and the Handoff.
- `apps/web/src/lib/features/import-export/editor-written-formats.ts` (`sqlFormatDialects`).
- `apps/web/src/lib/features/import-export/editor-export-source.ts` lines 50 to 60 (`coreFormatFor`) and 165 to 210 (`downloadNote`, `write`).
- `apps/web/src/lib/features/import-export/editor-export-source.test.ts` lines 1 to 135 (the session helpers and the EX-01.1 and other-dialect tests to copy).
- `apps/web/src/lib/core/ts-core/export/sql/mysql-dialect.ts` lines 20 to 40 (the writer takes `mysql` and `mariadb`).
- `website/lib/landing/product-facts.test.ts` lines 30 to 60 (reads `sqlFormatDialects`; must stay green).
- `CHANGELOG.md` lines 7 to 12 (Unreleased; add a `### Fixed` heading after `### Added` if there is none).

## Known facts

- (2026-12-12, adviser) `coreFormatFor` returns `"sql"` for a SQL format only when the diagram's dialect is in `sqlFormatDialects[format.id]`; with `mariadb: ["mysql"]` and `mysql: ["mysql"]`, a MariaDB diagram can write no SQL at all, and the dialog says "This diagram is MariaDB. Switch its dialect to export ...".
- (2026-12-12, adviser) A diagram reaches the MariaDB dialect from a JSON diagram file (`"dialect": "mariadb"`); the dialect switch in the status bar offers only PostgreSQL and MySQL (`switchableDialects`).

## Code

Files: `apps/web/src/lib/features/import-export/editor-written-formats.ts`, `editor-export-source.test.ts`, `CHANGELOG.md`; `~/prefetch/dbtablesketch/mariadb-sql-export/pr-body.md`.

1. `sqlFormatDialects`: `mysql: ["mysql", "mariadb"]`, `mariadb: ["mysql", "mariadb"]`, `postgresql: ["postgresql"]` (D2). Keep the comment true ("the diagram dialects each SQL format can be written from").
2. `editor-export-source.test.ts`: a helper that opens a session whose diagram is MariaDB (as `openEveryFieldSession` does, with the dialect set to `mariadb`; if the helpers build the document from a fixture, set its `dialect`), then `test("EX-01.1 a MariaDB diagram writes MySQL and MariaDB SQL", ...)`: `canWrite` is true for `mysql` and `mariadb`, false for `postgresql`, `downloadNote` for `mariadb` is the editor note, and `write` for `mariadb` sends the core a `sql` export (as the "write sends the scope and the SQL options" test checks). Leave the PostgreSQL other-dialect test as it is.
3. `CHANGELOG.md` under Unreleased, `### Fixed`: "A diagram in the MariaDB dialect can export SQL again, as MariaDB or MySQL."
4. Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/import-export`, `cd website && bun test ./lib`, then `bun run check` at the root and `bun scripts/ci/no-em-dash.ts`.
5. Once all 29 check runs on the head pass: `pr-body.md` (what users get, the test, test plan as plain bullets, no closing keywords), `gh pr edit 640 --body-file ~/prefetch/dbtablesketch/mariadb-sql-export/pr-body.md`, `gh pr ready 640`.

## Steps

1. `git pull` on `fix/mariadb-sql-export`.
2. Follow the Code section.
3. Commit (`fix:[#638] ...`), push, wait for CI on the head commit and fix what this part broke.
4. Tick this part in Status, rewrite Handoff, commit and push, wait for CI on that commit, then mark the pull request ready.

## Done when

- When the EX-01.1 MariaDB test passes, every check on the head commit passes and the pull request is ready.

## Review before ending

- `git diff origin/develop --stat` lists only the files in Code plus this plan folder.

- Tick this part in README Status and rewrite README Handoff.
