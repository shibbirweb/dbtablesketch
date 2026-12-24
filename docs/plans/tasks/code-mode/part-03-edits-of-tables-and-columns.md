# Part 3: Edits of tables and columns

## Goal

A change of a table, a column or an index on the canvas changes only its own lines of the text.

## Read first

1. This plan's README and part 2's Handoff.
2. CM-04 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`); D8, D16 and D31 of `docs/plans/archive/dbml-parser/README.md`.
3. The files the Code section names.

## Known facts

- `rowan` keeps every byte with its range, and a comment belongs to the node below it only when no blank line stands between (D8 of the parser's plan).
- `write_dbml.rs` writes a whole document; its functions for one table, column, setting list and index are what a new line needs.
- A name can stand in many places: an alias, inline `ref`, `Ref` blocks, `TableGroup`, `Records`, an index, an enum's columns.

## Code

Files: `crates/dbtablesketch-core/src/dbml/edits/` (new: one file for each kind of object), `write_dbml.rs`, `code_mode/`.

1. **Compare** the schema the text reads to with the document's, object by object, matched by id, into a list of what was added, changed, moved and removed.
2. **Edits** for tables (name, schema, note, color, add, delete), columns (name, type, `pk`, `null`, `unique`, `increment`, default, note, check, add, delete, order) and indexes. A setting is added to or taken out of the list that is there; an emptied `[ ]` goes. A rename follows every place that names the object, and an alias stays an alias.
3. **Deleting** takes the object's lines, the comments above it and the one on its line (CM-04.2).
4. **New text** takes its siblings' indentation, tabs or spaces, and line ends (CM-04.3).
5. **The safety net**: after the edits the text is read again, and when it does not give the document's schema the objects that differ are written again whole, then the text as a whole; each fallback is counted, and the fixtures must need none.
6. **Tests**: one per command on a fixture full of comments and uneven spacing, comparing every other byte; a seeded test that makes random commands on every fixture and reads the text after each.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every command of tables, columns and indexes in CM-04.1 has its test, and the seeded test finds no difference.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No test accepts a whole text written again where a line was enough.
- Tick this part in README Status and rewrite README Handoff.
