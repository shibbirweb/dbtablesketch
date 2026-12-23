# Part 1: Links to existing tables

## Goal

A foreign key in an SQL import to a table that is only on the canvas becomes a relationship to it, and the log says so (IM-13.1 to IM-13.4).

## Read first

1. This plan's README.
2. `docs/plans/acceptance/03-import-export.md`, IM-13 and IM-03 (`grep -n`).
3. The files the Code section names.

## Known facts

- `relationshipFor` in `ts-core/import/sql/sql-schema-builder.ts` (Rust `import/sql/schema_builder.rs`) resolves foreign keys at the end of the parse. A missing table is the warning `Foreign key on orders refers to table users, which is not defined; it was not imported`, a missing column its own.
- The parser does not know the diagram, only its dialect; the parse may run in another module. `import.parse` finishes in `finish_import_parse` (`import_requests.rs`; `requests/import-requests.ts`), where the current diagram is at hand.
- `import.apply` runs `objects.delete` (Override) and `objects.paste` as one step. A paste gives every object a new id; Rust pastes the typed objects (`prepared_paste`) and keeps the operation's text for a redo. Keep both renames clashing tables `_copy` in the paste.
- Names are compared with `name_key` (without case), a schema with its name; PostgreSQL's `public` is the diagram's own (null).

## Code

Files: `ts-core/import/importer.ts`, `sql/sql-schema-builder.ts`, `requests/import-requests.ts`, new `import/links-to-diagram.ts` with tests; `crates/dbtablesketch-core/src/import/` `mod.rs`, `sql/schema_builder.rs`, `import_requests.rs`, `open_imported.rs`, new `links_to_diagram.rs`; the paste (`ts-core` and Rust `operations`) for point 4; the shared SQL import fixtures when their form changes; `docs/plans/09-core-interface.md`; this README.

1. **What the parse leaves open.** `ParsedImport` gets `outside_foreign_keys`: the foreign keys whose table is not in the input, each with its line, name, the table and columns it starts from (their ids in the parsed schema), the schema, table and column names it goes to (none for the primary key) and its two actions. They are no warnings yet. A foreign key to a table in the input with a missing column stays the warning it is.
   Every importer gives the list; our JSON gives an empty one. The payload fixtures of `sql-import/` hold the warnings: the fixtures' own form gets the list, written by the TypeScript test.
2. **Finding the table.** `linkToDiagram(document, foreignKey)`: the table by schema and name; without a schema in the text the diagram's own schema first, then the only table of that name in any. Then its columns by name, or its primary key when none is written. The counts of columns have to match. The answer is the link, or which name is missing.
3. **`import.parse`** puts a line in `warnings` for each, sorted by line with the others: `Foreign key from orders to users links to the table on the canvas`, or today's words when the table or column is missing (IM-13.2). `stats.relationships` counts the links that will be made. `open` has no diagram: today's warnings.
4. **`import.apply`** finds them again on the diagram of that moment (D4), without the tables that Override deletes: those are in the import, so its foreign keys name the imported one already (IM-13.3; with Keep both the same, whatever its new name is). The paste takes the links along: a list beside the payload with the parsed ids on one side and the diagram's ids on the other, so the relationship is made in the same operation, with new ids, and a redo makes the same. The operation's text for the history holds it too. A normal paste from the clipboard never reads that list.
   The kind follows the importer's own rule (`one_to_one` when the columns are a key), `from_optional` when a column takes null, `to_optional` false.
5. **Undo** (IM-13.4): the relationships go with the tables; the existing tables, their columns and layout are byte for byte as before.
6. **Tests**, titles by criterion, in both cores: `users (id)` on the canvas and `orders` imported, inline and `ALTER TABLE`; without columns; a composite key; a schema given, left out and found in another; two tables of the name in two schemas and none given (no link, the log says the name is there twice); a missing table and a missing column; the import has the table too, with Keep both and Override; the table renamed or deleted between parse and apply; undo and redo; a MySQL file with 1,000 such keys into 1,000 tables ends quickly (maps, no searching per key).
7. `09-core-interface.md`: the log lines and what `stats` counts. No CHANGELOG line: part 4 adds it.

## Steps

1. `git pull` on `feat/import-into-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both cores give the same log and the same document for every case of point 6.
- Importing into an empty diagram gives the documents and logs it gave.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; an import into an empty diagram gives what it gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
