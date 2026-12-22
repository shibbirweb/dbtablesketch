# Part 6: The writer, and text and model both ways

## Goal

Our writer writes everything the model holds that DBML can say, and a document written and read again is the same document (CM-03.3).

## Read first

1. This plan's README and part 5's Handoff, above all For part 6.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.3 (`grep -n`).
3. The files the Code section names.

## Known facts

- The writer has a TypeScript twin, `apps/web/src/lib/core/ts-core/dbml/write-dbml.ts`; the two give the same bytes. The clipboard's plain text and the DBML export use it, so people see this part's change: it needs a CHANGELOG line.
- The shared export fixtures (`packages/core-protocol/fixtures/export/*.json`) hold DBML for `blog`, `empty` and `every-field`; `dbml/every-branch-schema.dbml` is the TypeScript writer's text of the `.json` beside it. Rewrite them only with their commands.
- The task `markdown-for-ai` adds entries to the same export fixtures on its own branch: change only the DBML entries, by the command, so the two merge by writing the files again.
- The reader's rules are in `dbml/literals.rs` and `type_text.rs`: a `'''` text loses its common indentation and a blank first and last line before its escapes are read (D14); in an expression only an escaped backtick is an escape.

## Code

Files: `crates/dbtablesketch-core/src/dbml/write_dbml.rs`, `tests.rs`, `mapping_link_tests.rs`, new `round_trip_tests.rs`, `every-branch-schema.dbml` and `.json`; `apps/web/src/lib/core/ts-core/dbml/write-dbml.ts` with a test; the export fixtures; `CHANGELOG.md`; this README. TypeScript first, then Rust.

1. **Texts.** One function in each core. In `'''`, spaces or tabs that all lines share are written as `\u0020` and `\t` on the first line that has text (one escaped character there is enough to keep the others' indentation: check it against the reader), a blank first line and a blank last one get their line end as `\n`; `\r` and other control characters are escapes in every form. A text of one line stays in single quotes.
2. **Expressions**, of defaults, checks, indexes and records: a backtick is escaped, and one that ends in a backslash gets a space after it, since the backslash would escape the closing backtick.
3. **Types.** `unsigned` stands behind the type inside the quotes: `"bigint unsigned"`, `"decimal(10, 2) unsigned"`. In a quoted type backslashes are escaped before the quotes. An `enum` or `set` with a value that holds a quote or a backslash is written quoted. A named enum has its schema in front when it has one: `sales."order status"`, with `[]` behind it.
4. **Columns:** `` check: `...` `` for each check without a name. A check with a name goes to the table's `Checks { }` block, before the table's own (D31).
5. **Tables:** `Indexes`, then `Checks { }` with `[name: '...']`, then `Note`, then `Records (a, b) { }` with a row per line. A record's text in quotes, a number and `true`, `false` and `null` bare, an expression in backticks. Records without rows are written with an empty block.
   An index part with `desc` stands in parentheses with `[desc]`, also alone: `(created_at [desc])`.
6. **Relationships:** `?` on the side that is optional, `note` for the comment beside `delete`, `update` and `color`.
7. **The rest:** an enum's comment as `[note: '...']` in its header; a group's `color` and `note` in its header. A sticky note's color, size and group are not written: DBML has no words for them, and part 7 keeps them by the note's name.
8. **What DBML cannot say** stays in `as_dbml_can_say` with a comment each, and only that: remove `desc` from it; add a named column check moving to the table, a schema's comment, an index part's `length`, a note's color, size and group, a schema named `public`, a second relationship on the same columns, an empty text or list where the reader gives none. Move the helper and `with_ids_by_order` where both test files use them.
9. **Tests.** `round_trip_tests.rs`, `// AC: CM-03.3`: every document of `fixtures/documents/`, the three valid file format fixtures and `every-branch-schema.json` (give it one of everything above that it lacks) is written, read and compared with `as_dbml_can_say` of itself; the text has no error in `diagnose`; writing the read document gives the same text again.
   A second test writes a few thousand small schemas made from a fixed seed (the generator of `syntax_tests.rs`): names, texts and expressions out of quotes, backslashes, backticks, `'''`, line ends, tabs, spaces at both ends, letters of other scripts; types with values and params; each setting on and off. This is the test that finds the escapes: let it run long once, and keep it under about 5 seconds.
   In TypeScript a test per point 1 to 7 on small schemas; Rust compares its bytes through the shared fixtures.
10. CHANGELOG, `[Unreleased]`, one line for users: the DBML export and copied DBML now hold checks, sample rows, optional sides, descending index columns, unsigned types, and the comments of relationships, enums and groups.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every document of the tests comes back as it was, and the seeded test passes.
- Both cores give the same DBML on every shared fixture.
- Every check on the head commit passes (see the rule on macOS).

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
