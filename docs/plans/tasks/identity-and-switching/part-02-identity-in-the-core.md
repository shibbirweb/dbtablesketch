# Part 2: Identity in the core

## Goal

An identity column keeps its seed and increment through everything the core does.

## Read first

1. This plan's README and part 1's Handoff.
2. CO-07 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`), identity in `docs/plans/06-data-model.md`.
3. The files the Code section names.

## Known facts

- The model has `identity` with seed and increment, the SQL Server import reads it (`identity_pre_pass.rs`, `sqlserver_columns.rs`) and the export writes it; the docs view words it (`docs-description.ts`).
- `auto_increment` and `identity` are two fields. The SQL Server import sets both (`06-data-model.md`, the `identity` row), and the SQL export asks for `IDENTITY` only when `auto_increment` is true (`write-sql.ts:442` and its Rust twin), so an identity alone is lost from the script. Rule for this plan (adviser): on SQL Server an identity column has both, `auto_increment: true` and `identity: { seed, increment }`; the operations of both cores keep them in step whichever of the two a request sets. Turning it off clears both. An opened file with only one of them counts as an identity column, with 1 and 1 where the numbers are missing.
- The types that can count are written in `sqlserver_dialect.rs` (`auto_increment`, line 150) and `sqlserver-dialect.ts` (`countingTypes`, `decimalTypes`): use one list for the export, the operation and the rule, not a second copy.
- `TypeAttribute` already has `"identity"` (`type_catalog/catalog_type.rs`), and `sqlserver_types.rs` marks its types with `auto_increment` today. Part 3's control reads what the catalog says.
- A change of dialect: `change_column` in `dialect_conversion/change_dialect.rs` (about line 445) has the pattern to copy, `stops_counting` with `old_type_text.push_str(" auto_increment")`; what is listed there reaches the Issues panel. `identity` is not touched there today, so it stays behind on a MySQL diagram. The twin is `ts-core/dialect-conversion/`. Tests go beside `sqlserver_tests.rs`. One undo gives everything back.
- The rule for two identity columns is a new type in the registry of `validation/error_rules.rs` and `ts-core/validation/error-rules.ts`, with the shared issue fixtures. It speaks only on SQL Server.
- DBML keeps the seed and step by id (`dbml/matching/kept_details.rs`, `keep_identity`): when `increment` is taken out of the text, both fields go; put into it on SQL Server, the column gets 1 and 1. Check that a change made in the text cannot leave the two fields out of step.
- Rust tests carry `// AC: CO-07.x` above the `fn`, not inside it.
- Begin with the check runs of the branch's newest commit (the handover after `02b63419`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-core/src/` (`operations/`, `validation/`, `dialect_conversion/`, the import and export where a fixture shows a fault), the TypeScript twins, the shared fixtures.

1. **Which types** take it (CO-07.1), and what a change of type does to it.
2. **One for each table**: a second is refused, two in an opened or imported diagram are an error in the list.
3. **A change of dialect** both ways, with what is lost listed.
4. **The round trip** on SQL Server 2022 in the `sql` job.

## Steps

1. `git pull` on `feat/identity-and-switching`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CO-07.4, CO-07.5 and CO-07.6 have tests in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No other dialect's golden file changed.
- Tick this part in README Status and rewrite README Handoff.
