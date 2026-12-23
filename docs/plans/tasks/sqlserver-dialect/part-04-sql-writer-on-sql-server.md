# Part 4: SQL writer on SQL Server

## Goal

SQL Server's SQL is written and runs on a SQL Server 2022 in CI (DB-15.7); MySQL and MariaDB get nothing they refuse (D6).

## Read first

1. This plan's README and part 3's Handoff.
2. DB-15 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The `sql` job takes its databases from one version list; `export/database-under-test.ts` has the clients.
- Microsoft's registry has `mssql/server:2022-CU28-GDR1-ubuntu-22.04` (seen 2026-12-23). It waits for the owner (D5).
- `export/laravel/refused_by_database.rs` has the rules of D6.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/sqlserver-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The fixture with every object kind runs on the server and comes back the same.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the other four dialects give what they gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
