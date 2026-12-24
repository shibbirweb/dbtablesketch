# Part 2: Laravel migrations for SQL Server

## Goal

File > Export writes Laravel migrations for a SQL Server diagram, and they run (EX-03.4).

## Read first

1. This plan's README and part 1's Handoff.
2. EX-03 in `docs/plans/acceptance/03-import-export.md` and D4, D7 to D27 of `docs/plans/archive/laravel-migrations/README.md`.
3. The files the Code section names.

## Known facts

- Both cores refuse a SQL Server diagram in `laravel_exporter.rs` and `laravel-exporter.ts`; `testedDialects` in `laravel-app-under-test.ts` is the list of what runs.
- A Blueprint method is used only when Laravel makes the same type of it (D7); everything else is `rawColumn`. Laravel's own grammar for SQL Server is `SqlServerGrammar.php` in the Laravel app's `vendor/`.
- Laravel's connection is `sqlsrv`. The runner's PHP has `pdo_dblib` (FreeTDS) and no `pdo_sqlsrv`; Laravel's `SqlServerConnector` picks the driver from what PHP has and falls back to `dblib` (verify in `vendor/laravel/framework/src/Illuminate/Database/Connectors/SqlServerConnector.php`). Use that. **Never install Microsoft's ODBC driver or `pdo_sqlsrv`** (D6): when `dblib` cannot do what a test needs, run that statement through `sqlcmd` in the container instead, and say so in Handoff.
- FreeTDS cuts long texts and reads dates its own way; ask the schema's facts through `sqlcmd`, as `sqlserver-on-database.test.ts` does, and use Laravel only to migrate and roll back.
- The container's password is in the matrix entry of `ci.yml` (`options`); the Laravel steps need it as a variable of their own.
- What SQL Server refuses or does differently is in the SQL dialect of both cores (filtered unique indexes, `NO ACTION`, `sp_addextendedproperty`, several cascade paths).

## Code

Files: `crates/dbtablesketch-core/src/export/laravel/`, `apps/web/src/lib/core/ts-core/export/laravel/`, `packages/core-protocol/fixtures/export-files/`, `apps/web/src/lib/features/import-export/editor-written-formats.ts`, `ci.yml`, `CHANGELOG.md`.

1. **The dialect**: its column methods by D7, its raw SQL from the SQL dialect, schemas in a migration of their own (D12), comments and what Blueprint cannot say as `DB::statement`.
2. **Golden files** for the online shop, the hard cases and the columns, byte for byte in both cores and from the built module.
3. **The run** (EX-03.5's test): migrated on SQL Server, compared with the diagram and rolled back.
4. **The dialog** offers Laravel for a SQL Server diagram; the tests that expect a refusal change with it.

## Steps

1. `git pull` on `feat/sqlserver-on-a-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-03.4 has its golden files for every dialect.
- The migrations run and roll back on SQL Server in CI.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The other dialects' golden files did not change.
- Tick this part in README Status and rewrite README Handoff.
