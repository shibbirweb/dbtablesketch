# Part 1: Defaults that name a renamed enum

## Goal

When an enum gets a new name, the defaults that cast to it (`'pending'::order_status`) follow it, so the exported SQL names a type that exists.

## Read first

1. This plan's README.
2. The files the Code section names.

## Known facts

- Found in `archive/import-into-diagram/`: Keep both renames a clashing enum of our own files (IM-11.2) and updates the columns that use it by id, but a default such as `'pending'::core.order_status` is text and keeps the old name.
- The rename happens in `paste_enums` (`crates/dbtablesketch-core/src/operations/paste_operations.rs`, `renames_clashes`) and `paste-operations.ts`; columns are mapped a little later in the same paste.
- `enum.update` (`schema_operations.rs`, `schema-operations.ts`) can change an enum's name or schema and already finds the tables that use it; it leaves their defaults alone too.
- PostgreSQL writes the cast with the schema when it is not on the search path, with quotes where the name needs them, and `[]` for an array.

## Code

Files: both cores' paste and schema operations, one new small module in each (`operations/enum-casts.ts`, `enum_casts.rs`); their tests; a case in `packages/core-protocol/fixtures/import-our-files/cases.json`; `CHANGELOG.md`; this README.

1. **One function**, `defaultWithRenamedEnum(expression, before, after)`: when the text ends with `::` and the enum's old name, as written by PostgreSQL (with or without its schema, quoted or not, case as identifiers have it, spaces around `::` allowed, `[]` after it kept), it gives the text with the new name in its place, else the text as it was. The new name is quoted where the SQL writer would quote it, and has its schema when the old one had. Look at how the default is stored (its kind) and only touch expressions.
2. **Paste:** for each pasted column whose type is an enum that got another name or schema, its default goes through the function, in the same change as its type.
3. **`enum.update`:** when `name` or `schema_id` changes, the defaults of the columns that use it follow in the same undo step, and the tables count as touched, as they do today.
4. **Tests**, the same cases in both cores: each form of the name; a name that only starts like the enum's; a cast to another type; a cast in the middle (kept, D2); undo of `enum.update` gives the old text; the shared import case with Keep both, whose title says `IM-11.2`.
5. **CHANGELOG**, Fixed, one line for users.

## Steps

1. `git pull` on `fix/more-small-fixes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The exported SQL of a renamed enum's table names the new type, in both cores.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; only the fixtures this part names changed.
- Tick this part in README Status and rewrite README Handoff.
