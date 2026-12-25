# Diagram file fixtures

Language-neutral test documents for the DBTableSketch file format
(`docs/plans/06-data-model.md`, File format). The TypeScript package in
this folder's parent and, later, the Rust core's `format/` module are both
tested against them (`docs/plans/10-architecture.md`, File format).

Prettier skips this folder: every file in `valid/` is the writer's exact
output, so reading it and writing it again must give the same bytes.

| Folder | What every file must do |
| --- | --- |
| `valid/` | Follow `../schema/dbtablesketch.schema.json` (format version 8), read without warnings and write back byte for byte |
| `upgrade/` | Upgrade to the matching `valid/` file (see below) |
| `newer/` | Come from a newer format version: `blog-version-9` opens read-only with a warning; `tables-as-map-version-9` changed a known part's shape and cannot be opened |
| `invalid/` | Be refused; the tests list the problem code expected for each file |

## Files

- `valid/empty.dbts.json`: a diagram with nothing in it
- `valid/blog.dbts.json`: the example from `06-data-model.md`, with UUIDv7 ids
- `valid/every-field.dbts.json`: every field and every variant at least once
  (schemas, enums, both column type forms, every default kind, identity,
  expression index parts, composite keys, checks, records, all three
  relationship kinds, groups, notes, every layout map, a line with a bend
  and one shaped by hand, an index part with a MySQL prefix length)
- `valid/dbml-text.dbts.json`: the blog with a code mode text (`dbml_text`)
  that reads to its schema, with comments, tabs, blank lines, CRLF and LF
  line ends, emoji and trailing spaces, all kept

- `upgrade/blog-version-1.dbts.json`: `valid/blog.dbts.json` as format
  version 1 saved it; the shipped steps to version 2 (a relationship layout may
  carry `flow_reversed`, RL-04.2) and on to the current version must give
  `valid/blog.dbts.json` byte for byte
- `upgrade/blog-version-2.dbts.json`: `valid/blog.dbts.json` as format
  version 2 saved it; the shipped step to version 3 (every table layout gets
  `locked: false`, TB-14) and on to the current version must give
  `valid/blog.dbts.json` byte for byte
- `upgrade/blog-version-3.dbts.json`: `valid/blog.dbts.json` as format
  version 3 saved it; the shipped step to version 4 (a relationship layout
  may carry `route`, RL-12) and on to the current version must give
  `valid/blog.dbts.json` byte for byte
- `upgrade/blog-version-4.dbts.json`: `valid/blog.dbts.json` as format
  version 4 saved it; the shipped step to version 5 (a column index part may
  carry `length`, a MySQL prefix length, EX-02.2) and on to the current
  version must give `valid/blog.dbts.json` byte for byte
- `upgrade/blog-version-5.dbts.json`: `valid/blog.dbts.json` as format
  version 5 saved it, with `autosave_seconds: null`; the shipped step to
  version 6 (`null` means autosave off, so an older `null`, which no app
  could set, becomes 20; a number is kept, DM-03.5) and on to the current
  version must give `valid/blog.dbts.json` byte for byte
- `upgrade/blog-version-6.dbts.json`: `valid/blog.dbts.json` as format
  version 6 saved it; the shipped step to version 7 (`dbml_text`, the code
  mode text, null in every older file, CM-03.7) and on to the current
  version must give `valid/blog.dbts.json` byte for byte
- `upgrade/blog-version-7.dbts.json`: `valid/blog.dbts.json` as format
  version 7 saved it; the shipped step to version 8
  (`settings.code_relationships`, `separate` in every older file, CM-13)
  must give `valid/blog.dbts.json` byte for byte

## The synthetic version 0

Format version 1 is the first real version. To prove the upgrade chain
(CR-06.2), the tests define a version 0 that never shipped, and a test-only
step from 0 to 1:

- a relationship's `kind` was called `cardinality`
- `settings.relationship_style` did not exist (the step adds `"labels"`)
- `layout.relationships` did not exist (the step adds an empty map)

`upgrade/blog-version-0.dbts.json` upgraded by that step and the shipped
ones must equal `valid/blog.dbts.json` byte for byte once written.
