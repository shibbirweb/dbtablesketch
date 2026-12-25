# Part 2: On real databases

## Goal

What we write runs in an AdonisJS app and makes the tables of the diagram.

## Read first

1. This plan's README and part 1's Handoff.
2. EX-05.5 in `docs/plans/acceptance/03-import-export.md` (`grep -n`), EX-03.5 for the pattern.
3. The files the Code section names.

## Known facts

- The `sql` job runs Laravel's files with `apps/web/tests/laravel` and `laravel-on-databases.test.ts` on each database; a new job needs `sync-required-checks.ts`, a new step in that job does not.
- Versions 7 and 6 write the same files but for the header (D4), so one golden set runs in both apps.
- `~/prefetch/dbtablesketch/adonisjs/check/run.ts` compiles and runs the files already: start the test from it.
- SQL Server's container is accepted in CI only (owner, 2026-12-24); Microsoft's ODBC driver is not installed, and Lucid's SQL Server driver does not need it.
- Never start a database on the laptop for this; push and let the `sql` job run it.
- `package.json` files of the pinned apps are installed with Bun, with one `bun.lock` of their own or in the workspace as `tests/laravel`'s tools are, never an npm lockfile. New dependencies have AGPL-compatible licenses.
- Begin with the check runs of the branch's newest commit (the handover after `6aa5b227`; its push cancels the run of the one before).

## Code

Files: `apps/web/tests/adonisjs/` (new, one pinned app for each version), `apps/web/src/lib/core/ts-core/export/adonisjs-on-databases.test.ts` (new), `.github/workflows/ci.yml`, Dependabot's settings.

1. **The apps**, pinned, with as little as a migration needs.
2. **Run and roll back** each golden zip on its database, dump and import what it made, and compare.
3. **What a database refuses** goes back into the exporter with a fixture.

## Steps

1. `git pull` on `feat/adonisjs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-05.5 passes in the `sql` job for each version on every database the drivers allow.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The `sql` job took at most two minutes more.
- Tick this part in README Status and rewrite README Handoff.
