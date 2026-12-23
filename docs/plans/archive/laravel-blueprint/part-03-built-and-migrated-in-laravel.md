# Part 3: Built and migrated in Laravel

## Goal

CI runs `php artisan blueprint:build` on each golden file and migrates the result on its database (EX-04.5).

## Read first

1. This plan's README and part 2's Handoff.
2. EX-04 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The `sql` job runs the exported Laravel migrations in `apps/web/tests/laravel` on each database (`laravel-on-databases.test.ts`, `database-under-test.ts`); `composer.json` pins `laravel/framework` 13.49.0 and PHP 8.3. SQL Server has no job.
- Blueprint 2.13.0 asks for `illuminate/*` 12 or newer, `symfony/yaml` 7 or newer, `laravel-shift/faker-registry` and `nunomaduro/termwind`. Its command also writes models, factories and tests unless `--only=migrations,models`; read `BuildCommand.php` for its options.
- From part 2 (Handoff): PHP and Composer run on the laptop (Herd), so the lock file is made there, for PHP 8.3 as `config.platform` says. Every golden file builds with 2.13.0; only SQLite's migrations have run. The `library` schema of `blueprint-hard-cases-postgresql` has to be made before `migrate`, as its comment says.
- The comments name the diagram's tables and columns; the draft may name them otherwise, also in a comment.
- `import.wasm` is at 817,138 of the 819,500 this plan stops at (D14): fix with the least Rust.
- The schema a migration made is dumped and imported again, then compared (`as-laravel-makes-it.ts` for the types Laravel makes otherwise).

## Code

Files: `apps/web/tests/laravel/composer.json`, `composer.lock`, its README and `.gitignore`; new `ts-core/export/blueprint-on-databases.test.ts`; `.github/workflows/ci.yml` (the `sql` job); the config list EX-03.5 names; fixes in `export/blueprint/` of both cores; this README.

1. **Composer:** `laravel-shift/blueprint` 2.13.0 exactly, with `composer update laravel-shift/blueprint --with-dependencies` in the pinned PHP (no PHP on the laptop: say so and let CI make the lock file only if there is no other way; a container is fine when Docker runs). The lock file's licenses must fit AGPL (they are only for tests). Discovery must not change the migrations' tests.
2. **The test**, per dialect: for each golden file of that dialect a clean copy of the app's folders, `draft.yaml` in it, `php artisan blueprint:build --only=migrations,models`, then `php artisan migrate`, dump, import again, compare the tables and columns with the fixture's but for the objects the file's comments list (read from the comments, not from a list of its own); then drop everything. PHP reads each model without an error (`php -l`).
3. **CI:** one step after the migrations' in the `sql` job, with its cache; no job of its own, so the required checks stay as they are.
4. **Fix what Blueprint or a database refuses** in the exporter, in both cores, rewrite the golden files and add the rule to Decisions. Nothing is left out without its comment.

## Steps

1. `git pull` on `feat/laravel-blueprint`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The step passes for MySQL, MariaDB, PostgreSQL and SQLite and fails when a golden file is spoiled on purpose (tried once, in a commit that is then taken back with a new one).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; no required check was renamed.
- Tick this part in README Status and rewrite README Handoff.
