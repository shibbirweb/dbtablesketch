# Part 3: Indexes, types and settings

## Goal

The Rust core implements `index.add`, `index.update`, `index.delete`, `index.move`, `check.add`, `check.update`, `check.delete`, `schema.add`, `schema.update`, `schema.delete`, `enum.add`, `enum.update`, `enum.delete`, `diagram.update`, `settings.update` and `dialect.change` (with its type conversion) as the TypeScript core does; their conformance checks, and the editing checks part 2 left waiting on them, pass natively and join `passing-checks.txt`.

## Read first

- `README.md` (rules, D1 to D10) and the Handoff (part 2: the `Operation` trait, the `OPERATIONS` list, the recorder's locator closures, `require_no_other_primary_key`, `with_field_changes`, and the checks waiting on this part).
- `docs/plans/09-core-interface.md` lines 173 to 272 (the payloads of these operations; grep their names).
- `apps/web/src/lib/core/ts-core/operations/index-operations.ts` (164 lines), `schema-operations.ts` (99), `diagram-operations.ts` (37), `dialect-conversion/change-dialect.ts` (231) and `dialect-conversion/dialect-conversions.ts` (115); `type-catalog/catalog-type.ts`, `index.ts`, `mysql-types.ts`, `postgresql-types.ts` (326 lines together) only as far as `change-dialect.ts` uses them; `index-names.ts` if index operations name indexes.
- `packages/core-protocol/src/operations.ts`: only these operations' types.
- `packages/core-protocol/conformance/checks/dialect-checks.ts` (160 lines) and, in `checks/operation-checks.ts` and `checks/editing-checks.ts`, the checks whose `requires` name one of these operations (grep `op:index\.`, `op:check\.`, `op:schema\.`, `op:enum\.`, `op:diagram\.`, `op:settings\.`, `op:dialect\.`).
- `crates/dbtablesketch-core/src/operations/mod.rs`, `table_operations.rs` (how part 2 wrote an area file), `delete_objects.rs`, `primary_key.rs`, `field_checks.rs`.

## Known facts

- (2026-12-12, adviser) `dialect.change` converts column types, defaults and enums both ways and reports columns without an exact match, as one undo step (DB-14.2's check). Its conversion tables live in the TypeScript type catalog; port only what the conversion reads (the catalog's full listing for `catalog.get` belongs to a later task, which may reuse this port; keep the ported tables in a `type_catalog/` module so it can).
- (2026-12-12, adviser) Deleting an enum that columns still use fails with `conflict` (an editing check part 2 left skipped); a second primary key definition in a table fails with `conflict` (IX-02.2's check); the default table color check needs `settings.update`. Each of these joins the passing list once its capability exists.
- (2026-12-12, adviser) Deleting a schema moves or deletes what it holds as the TypeScript core does (read `schema.delete` and its `delete_objects` call); reuse part 2's `delete_objects.rs` rather than a second cascade.

## Code

Files: `crates/dbtablesketch-core/src/operations/` (`index_operations.rs`, `check_operations.rs` or with indexes as the TypeScript file does, `schema_operations.rs`, `diagram_operations.rs`, `mod.rs` for the `OPERATIONS` lines), `src/dialect_conversion/` (`mod.rs`, `change_dialect.rs`, `conversions.rs`), `src/type_catalog/` (what the conversion needs), `src/field_checks.rs` (new field check lists), `crates/dbtablesketch-core-harness/passing-checks.txt`, unit tests next to the code, this plan's README.

1. The sixteen operations, one type each, ported rule by rule with the TypeScript error codes and messages; each registered in `OPERATIONS` so `hello` reports it.
2. `dialect.change` with the conversion module and the type catalog tables it reads; one undo step.
3. Run the harness test; add every newly passing check to `passing-checks.txt` (sorted); none listed may fail.
4. Local checks: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked`, build the harness and run the Bun test, then `cargo clean`.

## Steps

1. `git pull` on `feat/rust-core-editing`.
2. Follow the Code section.
3. Commit (`feat:[#252] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke (PF-01.5 is the known near-flake: re-run it once).

## Done when

- When those operations' checks pass in CI, `passing-checks.txt` has grown and lost nothing, and every check on the head commit passes.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock` and this plan folder (plus earlier parts' files).
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (the new modules, what the type catalog port covers, the count of passing checks, what still waits on parts 4 and 5).
