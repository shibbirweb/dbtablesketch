# Part 2: Identity in the core

## Goal

An identity column keeps its seed and increment through everything the core does.

## Read first

1. This plan's README and part 1's Handoff.
2. CO-07 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`), identity in `docs/plans/06-data-model.md`.
3. The files the Code section names.

## Known facts

- The model has `identity` with seed and increment, the SQL Server import reads it (`identity_pre_pass.rs`, `sqlserver_columns.rs`) and the export writes it; the docs view words it (`docs-description.ts`).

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
