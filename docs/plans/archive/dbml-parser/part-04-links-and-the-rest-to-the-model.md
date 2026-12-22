# Part 4: Relationships, groups, notes, records and the project to the model

## Goal

The mapping covers the rest of Phase 2's DBML: `Ref` in every form with `?` sides, groups, sticky notes, records and the project, and our writer's `every-branch-schema.dbml` reads to the document it was written from (CM-03.2).

## Read first

1. This plan's README and part 3's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.2 and CM-03.8 (`grep -n`).
3. The files the Code section names.

## Known facts

- `docs/plans/06-data-model.md`, Relationship: `from` is the side with the foreign key; one to many (`<`) is stored as `many_to_one` with the ends swapped, so one relationship has one stored form. A table is in at most one group (`table.group_id`).
- A sticky note's color is one of 8 names, not a hex color; a new note is `yellow` with medium text (`operations/note_operations.rs`, `DEFAULT_NOTE_COLOR`). DBML gives a hex color (`sticky-note-color.dbml`).
- `table-group-color-and-note.dbml` names `merchants` in two groups.
- `every-branch-schema.json` beside the text is the document it was written from. It holds on purpose what DBML cannot say or our writer does not write yet: a column id no table has (`c-gone`, in an index and in the relationship `line order`), a relationship to a missing table (`dangling`), an `identity`, empty texts where null is meant (names, an alias, a color, a method), a `desc` index part, and notes without a name, which the writer calls `note_1` and `note_3`.
- In that text the relationship `line order` names `"c-gone"`, which `sales.orders` does not have.
- CM-03.8: a `Project` block's name and `Note` become the diagram's name and description, its `database_type` is only told, never applied.

## Code

Files, in `crates/dbtablesketch-core/src/dbml/`: `syntax_view.rs` (the views that are missing), `mapping/mod.rs`, new `mapping/relationships.rs`, `mapping/records.rs` and `mapping/groups_and_notes.rs`, `mapping_tests.rs`, `fixtures/documents/`; this README. `mapping_tests.rs` is long: put this part's tests in a new `mapping_link_tests.rs` and share the helpers.

1. **Looking up tables and columns.** `Mapping` gets a map from `QualifiedName` to the table's place in the list, one of bare names (none when several schemas have it, as for enums) and one of aliases, and per table one from a column's name to its id, which `add_indexes` uses too. A dotted name is exact. A bare one is a table of the diagram's own schema, then an alias, then the only table of that name anywhere. Of two with one name the first is meant.
2. **Relationships**, from `Ref` blocks (either form, every line) and from each `ref` setting of a column, in this order: those of columns as the tables stand in the text, then the blocks (D17). The endpoint of a setting is the other side; the column is the left one.
   - `>` is many to one from left to right; `<` the same with the sides swapped; `-` one to one from left to right; `<>` many to many from left to right.
   - A `?` belongs to the endpoint it stands beside: `from_optional` or `to_optional` of that endpoint after any swap. Without one both are false, whatever the columns say.
   - An endpoint's last name is the column, the ones before it the table; a list gives several columns.
   - Settings: `delete` and `update` (`set null` and so on, any case), `color`, `note` as `comment`. A block's own settings hold for its lines; the line's win. The block's name goes to the relationship; with several lines only to the first.
   - It is left out when a table or a column is missing, or the sides have different numbers of columns (part 5 reports each). The same link written twice, with the same columns on both sides and also when once from the other side, is made once; the first one stays (D18).
3. **Groups.** Name, `color`, the note of the header or of a `Note` line as `comment` (as for tables), and each member's `group_id`. A member is found as in point 1. A table in two groups stays in the first (D19). An empty group is kept.
4. **Sticky notes.** Name, content, `font_size` medium, no group. The color is `yellow`, whatever the text says (D20). A sticky note without a text has an empty one.
5. **Records**, of the top and in a table: the header's columns by name; inside a table without a list, all its columns in order. A value is a string, a number, `true` or `false`, `null`, an expression, or the last part of a dotted name; any other word is a string; an empty one is null. A short row is filled with null, a value beyond the columns is dropped, and a column no table has takes its values along (part 5 reports these). Two blocks for one table are joined: rows in the order of the text, over the columns of both, null where a block has no such column. No columns, no `records`; columns without rows keep an empty list.
6. **The project.** `MappedText` gets `project: Option<ProjectDetails>` with `name`, `note` and `database_type`, each an `Option<String>` as written; the first block counts.
7. **Expected documents.** Every fixture of `fixtures/` that is valid now has one, `header-forms`, `later-blocks`, `table-alias`, `names-in-other-scripts` and `note-multi-line-string` too, and of `dbml-core/` `general-schema`, `comments-in-odd-places` and `project-with-every-block`. Where there is a project the file is `{ "project", "schema" }`; choose one shape for all files if that is simpler, in a commit of its own. A test fails when a valid fixture has no document. Read each against its DBML by hand.
8. **`every-branch-schema.dbml`** (CM-03.2). A test helper `as_dbml_can_say(schema)` gives the document the text can stand for, by the list in Known facts and nothing more: unknown columns and links that name one are left out, `identity` is `auto_increment`, empty texts are null, a note without a name has the writer's, index parts ascend (part 6 removes that one, once the writer writes `desc`). Then `every_branch_text_maps_to_the_document_it_was_written_from` compares the mapped text with it, ids aside: a helper gives both the same ids by the order objects stand in the schema (tables, columns, enums and so on). Every line of the helper names what it stands for.
9. **Tests** on small texts, `// AC: CM-03.2` above those on whole constructs: each operator with each place of `?`, inline and in a block; the swap; actions and settings; an alias, a bare name in another schema, two schemas with one table name; a composite link; a link twice, and from the other side; a missing table, column and side; a group with a missing member; every kind of record value, short and long rows, two blocks; `// AC: CM-03.8` above the project's.
   Every prefix of each valid fixture maps without a panic (every 7th for the long ones).
10. The mapping must stay linear: a test maps a generated text of 2,000 tables with two refs and a group each, and checks only that it ends well under the time a quadratic one would take (a wide limit, such as 10 s in a debug build). No CHANGELOG line.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every Phase 2 construct has a fixture with its expected document, and `every-branch-schema.dbml` reads to its own.
- Every check on the head commit passes (see the rule on macOS).

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
