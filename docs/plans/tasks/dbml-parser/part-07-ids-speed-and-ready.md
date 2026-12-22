# Part 7: Ids, speed and the pull request

## Goal

A re-parse keeps the ids of what is still there, and what DBML cannot say with them (CM-03.4), and the time and size of the parser are known. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 6's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.4 and CM-03.6 (`grep -n`).
3. The files the Code section names.

## Known facts

- `map_to_schema` gives ids `dbml-1`, `dbml-2` and so on. Positions, sizes and line shapes are in `Layout`, by id (`model/layout.rs`), so an id kept is a position kept.
- The spike read 2,000 tables into tokens and a tree in 19.62 ms in WebAssembly; CM-03.6 allows at most 300 ms for a parse with its mapping, from the request to the answer, and is measured by a later task.
- `core.wasm` was 333,878 of 360,000 bytes after SQLite. Nothing the app calls uses the parser, so it is not in it (D3).

## Code

Files, in `crates/dbtablesketch-core/src/dbml/`: new folder `matching/` with `mod.rs`, `objects.rs` and `kept_details.rs`; new `matching_tests.rs`; `mod.rs`; new `crates/dbtablesketch-core/examples/dbml_speed.rs`; this README.

1. `pub fn keep_known_objects(mapped: SchemaSection, previous: &SchemaSection, new_id: &mut dyn FnMut() -> Id) -> SchemaSection`: the mapped schema with the ids of `previous` where an object is the same, and an id from `new_id` for every other. Every place that names an id (types, index parts, relationships, groups, records) follows. No `dbml-` id is left.
2. **The same object** has the same qualified name: schemas and groups by name, enums and tables by schema and name, columns by table and name, sticky notes by name (a note of `previous` without one by the name the writer gives it). Relationships by their name when they have one that is theirs alone, else by the columns they link, from either side. Indexes by name, else by kind and parts. Checks by name, else by their expression. Of two that fit, the first in order; each id is used once.
3. **Renamed in place** (CM-03.4): when a list has the same length as before and exactly one place whose names differ, while every other place holds the same name as before, the object there is the old one renamed. Tables, enums, groups and notes are lists of the whole text, columns one of their table, which may itself be renamed. Two renames at once, or one beside an added or removed object, are not guessed: those get new ids.
4. **What DBML cannot say** is taken from the kept object (D32): a note's color, size and group; an identity's seed and step while the column still counts; an index part's `length` while the part names the same column; a schema's comment; a check's place on its column when the text has it in `Checks` by the name the writer moved it with. Only what `as_dbml_can_say` lists, and nothing the text does say.
5. Everything through hash maps, so the time grows with the schema.
6. **Tests**, `// AC: CM-03.4`:
   - Rename a table and a column in the text of `every-field`'s document: ids, and with them every entry of its layout, stay; so do the relationships and indexes that name them.
   - Add, remove and move a block, a column, a value; swap two tables; two renames at once; a rename beside an added table; a table moved to another schema (a new one, by rule 2).
   - An unchanged text gives a schema equal to `previous` for every fixture of part 6, details of point 4 included.
   - No id twice, none missing and no reference to an id that is not there, on the seeded schemas of part 6 changed at random.
7. **Speed.** `examples/dbml_speed.rs` builds the text CM-03.6 describes (2,000 tables of 11 columns, indexes and a note each, two refs per table, groups and sticky notes, about 1.4 MB) and prints the median of 20 runs, in a release build, for: tree, mapping, diagnostics, matching, all. If all together is over 60 ms here, find the slowest step and make it faster first (WebAssembly in CI is two to four times slower). Write the numbers in Handoff.
   **Size:** build `core.wasm` once with a temporary export that calls the whole chain, note the gzip size against the build without it, and take the export out again. Say in Handoff what the `dbml.edit` task will find against the budget.
8. `mod.rs`: one dead code allowance for the module's public functions, with the reason. No CHANGELOG line of its own.
9. The pull request description: what the parser reads, writes and reports, that nothing in the app uses it yet but the writer, the criteria with tests (CM-03.1 to CM-03.4, CM-05.1 to CM-05.3), and that CM-05.6 and CM-03.8 have only their core half.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Ids and layout stay through the renames of CM-03.4, and an unchanged text changes nothing.
- Handoff names the measured times and size.
- Every check on the head commit passes (performance and CodeQL too; see the rule on macOS) and the pull request is ready.

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
