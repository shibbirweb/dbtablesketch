# Part 5: Links with changes

## Goal

A link with changes opens a new diagram, and the pull request is ready (PG-04.3).

## Read first

1. This plan's README and part 4's Handoff.
2. PG-04.3, D22 in `docs/plans/04-decisions.md` and `apply` in `docs/plans/09-core-interface.md`.
3. The files the Code section names.

## Known facts

- `apply` runs a list of operations as one step and rolls all of them back when one fails, with `details.op_index`.
- `paste_operations.rs` gives pasted objects new ids and keeps the references between them.
- `layout.auto` places tables (CV-05.2).

## Code

Files: `crates/dbtablesketch-core/src/operations/` or `src/session/`, `docs/plans/09-core-interface.md`, `packages/core-protocol/`, the TypeScript core, `features/diagram-links/`, `CHANGELOG.md`.

1. **The core**: a request that takes the operations with the link's ids, gives every made object a new id, keeps the references between the operations, applies them as one step on an empty diagram and lays out the tables without a position. An id the link did not make, or made twice, fails with its `details.op_index`. Watch `core.wasm`.
2. **The link**: `{ "ops": [...] }`, checked before it reaches the core; a failing one names its operation, counted from 1 for people, and opens nothing.
3. **Tests**: the fixture of PG-04.3 (tables, columns, a relationship, a group and a sticky note) in both cores and end to end; the same link opened twice gives no id twice; undo takes the whole step back.
4. **CHANGELOG**: lines for users on links, the tools pages and the formatter.

## Steps

1. `git pull` on `feat/links-and-tools`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- PG-04.3 has its tests.
- Every criterion of the README but PG-04.4's signed-out half is tested.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
