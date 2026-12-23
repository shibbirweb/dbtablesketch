# Part 5: Run in Laravel

## Goal

A CI job runs every golden file with `php artisan migrate` in a Laravel 13 app on its dialect's database, compares the schema they made with the fixture and rolls them back (EX-03.5).

## Read first

1. This plan's README and part 4's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-03.5 (`grep -n`).
3. The files the Code section names.

## Known facts

- The `sql` job of `.github/workflows/ci.yml` starts each database; `sql-on-databases.test.ts` runs scripts in it.
- This Mac has `php` and `composer` (Herd) and Docker, to try it before CI.

## Code

To be written just before this part starts.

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
