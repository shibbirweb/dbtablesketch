# Part 1: The difference of two documents

## Goal

Both cores answer `diff` for two documents, the same on every fixture pair (VH-05.1).

## Read first

1. This plan's README.
2. VH-05.1 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`), and D23 in `docs/plans/04-decisions.md`.
3. `diff` in `docs/plans/09-core-interface.md` and `docs/plans/06-data-model.md`, for what is layout.
4. The files the Code section names.

## Known facts

- `diff` has a name, a payload and a `DiffResult` in the protocol (`request_types.rs`, `packages/core-protocol/src/requests.ts`) and no handler: check that result type first and change it where the list below needs more.
- `core.wasm` is about 397,100 of 400,000 bytes. `import.wasm` has less room.
- Both documents are files: `read_document` checks and upgrades them, and gives a newer app's as read-only, which may be compared.
- `CR-02.1 the TypeScript core answers in a Web Worker and passes every conformance check` (`apps/web/src/lib/core/core-worker.test.ts`) takes 19 to 22 of its 30 seconds in CI and timed out once on a slow runner (2026-12-24, #942), while the WebAssembly core needs 3. Find what takes the time and make it shorter without dropping a check; if it cannot be, give the test 60 seconds.
- The base of this branch has no DBML import yet (#942 merges soon): `core.wasm` is 395,499 here and about 1,600 more with it, so keep it under 397,900 here.

## Code

Files: `crates/dbtablesketch-core/src/tools/document_diff.rs` (new), `request_types.rs`, the TypeScript core's twin, `packages/core-protocol/fixtures/document-diff/` with a README, the conformance checks, `docs/plans/09-core-interface.md`.

1. **The answer**: `added`, `changed` and `removed`, each a list of `{ kind, id, table_id?, name }`, and for a changed one its `changes`: `{ field, before, after }`, a rename being the field `name`. Kinds: tables, columns, indexes, relationships, enums, checks, groups, notes. In the order of the newer document, a table before what is in it, the removed ones in the older one's order. A table with a changed column is changed too, once.
2. **What is not a change**: position, size, color, collapsed and locked, routes, the document's own `meta`; and an object that only stands in another place of its list, except a column's place in its table and an enum's values, which are changes.
3. **Small code**: compare the two documents as JSON values with one table of kinds and one list of layout fields, not a comparison written per type. Measure after the first kinds work. If `core.wasm` does not stay under its budget with 500 bytes to spare, stop and end the part as blocked with the sizes and with what a module of its own (as `dbml.wasm`) would weigh; leave every budget as it is.
4. **It opens nothing**: the open document, its history and its revision stay as they are, and it works with no document open.
5. **Tests**: at least eight fixture pairs with their expected answer in JSON, read by hand (every kind added, changed and removed; renames; layout alone; a column moved; an older format; two that are the same; the online shop pair part 2 draws); both cores give it byte for byte; swapped sides give the reverse; two documents of 2,000 tables in time.

## Steps

1. `git pull` on `feat/compare-versions`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- VH-05.1 is proven on the fixtures in both cores.
- The sizes are in Handoff, under the budgets.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the generated types are up to date.
- Tick this part in README Status and rewrite README Handoff.
