# Part 5: Run in Laravel

## Goal

A CI job runs every golden file with `php artisan migrate` in a Laravel 13 app on its dialect's database, compares the schema they made with the fixture and rolls them back (EX-03.5).

## Read first

1. This plan's README and part 4's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-03.5 (`grep -n`).
3. The files the Code section names.

## Known facts

- The `sql` job of `.github/workflows/ci.yml` starts each database of the one version list as a service container (SQLite: none) and runs `sql-on-databases.test.ts`, which feeds scripts to the container's own client with `docker exec`. It has no `ports`. GitHub's Ubuntu 24.04 image has PHP 8.3, Composer 2 and `sqlite3`; Laravel 13 needs PHP 8.3 (check `php -m` there for `pdo_mysql`, `pdo_pgsql` and `pdo_sqlite`).
- The golden files are `packages/core-protocol/fixtures/export-files/laravel-*.json`; nine of them, the hard cases' diagrams in `diagrams/`, the online shop's in `fixtures/online-shop/`.
- This Mac has PHP and Composer (Herd) and Docker; `~/prefetch/dbtablesketch/laravel-migrations/app` is a Laravel 13.49.0 app and `scripts/unpack.ts` beside it writes a golden file's migrations. MySQL, MariaDB and PostgreSQL migrations have not run anywhere yet: expect faults.
- D20 (tables without columns) and D21 (`?` in SQL) are decided and not built.

## Code

Files: `ts-core/export/laravel/` and `crates/dbtablesketch-core/src/export/laravel/` with the golden files (steps 1 and 5); new `apps/web/tests/laravel/` (the app); new `ts-core/export/laravel-on-databases.test.ts` and what it shares with `sql-on-databases.test.ts` in a file of its own; `.github/workflows/ci.yml`, `scripts/ci/changes.ts` when the new folder has to count as JavaScript; this README.

1. **D20 and D21 first**, with their golden files: the file of a table without columns on MySQL, MariaDB and SQLite has the comment `This table has no columns, which <database> does not take, so nothing is created` in `up()`; foreign keys to such a table cannot be. SQL with a `?` outside its quotes runs with `DB::unprepared`; where Blueprint would send it (a raw column's check, a default, `rawIndex`), the table is written as SQL, as for names Laravel splits. Add a check with `?` (PostgreSQL's `jsonb` operator) to the hard cases.
2. **The app**, as small as Laravel 13 allows: `composer.json` with `laravel/framework` pinned to 13.49.0, its `composer.lock`, `artisan`, `bootstrap/app.php`, an empty `bootstrap/cache` and `storage` kept by `.gitignore` files, a README that says what it is for. No `.env`: the test gives every setting as an environment variable, the key too. `vendor/` is never committed. Exclude the folder from the tools that would format or check PHP or JSON there if they complain.
3. **The test** `laravel-on-databases.test.ts`, run where `SQL_DATABASE_DIALECT` is set, as the SQL one: for each golden file of the dialect, in a database of its own,
   - write the files to a temporary folder and run `php artisan migrate --realpath --path=... --force`; the output has every file as `DONE`;
   - dump the schema with the database's own tool (`mysqldump --no-data`, `mariadb-dump --no-data`, `pg_dump --schema-only`, `sqlite3 .schema`) and import it with the core;
   - compare it with the diagram the golden file came from: tables, columns with their type, null, default and key, indexes, unique keys, foreign keys with their actions, checks, enums. Differences the plan already names (Handoff, D7, D9, D14 and the names Laravel gives) are taken out by one function, `asLaravelMakesIt(diagram)`, with a comment for each; anything else is a fault of the exporter to fix, not a line to add there. The `migrations` table is left out;
   - `php artisan migrate:rollback`: only `migrations` is left, and no enum type.
   Titles: `EX-03.5 the Laravel migrations of <fixture> run and roll back on <database>`.
4. **CI, in the `sql` job** (D24): `ports` for the services, `composer install --no-interaction --no-progress` in the app's folder with Composer's cache, then the new test beside the old one. The job keeps its names, so the required checks stay. The port and the driver of each entry come from the matrix; `SQL_DATABASE_...` variables carry them.
5. **Faults:** run it here first with containers of your own (`mysql:8.4`, `mariadb:12.3`, `postgres:15`, `postgres:19`; names that say this task, removed afterwards; 8 GB of memory: one at a time). Fix what fails in both cores, write the golden files again, and list each fault in Handoff.
6. `import.wasm` has about 11,000 bytes left of its budget: build the modules once at the end and write the sizes in Handoff.
7. No CHANGELOG line.

## Steps

1. `git pull` on `feat/laravel-migrations`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust to the same bytes.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The job passes on every database and its log shows the migrations that ran and were rolled back.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
