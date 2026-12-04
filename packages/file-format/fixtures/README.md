# Diagram file fixtures

Language-neutral test documents for the DBTableSketch file format
(`docs/plans/06-data-model.md`, File format). The TypeScript package in
this folder's parent and, later, the Rust core's `format/` module are both
tested against them (`docs/plans/10-architecture.md`, File format).

Prettier skips this folder: every file in `valid/` is the writer's exact
output, so reading it and writing it again must give the same bytes.

| Folder | What every file must do |
| --- | --- |
| `valid/` | Follow `../schema/dbtablesketch.schema.json` (format version 3), read without warnings and write back byte for byte |
| `upgrade/` | Upgrade to the matching `valid/` file (see below) |
| `newer/` | Come from a newer format version: `blog-version-4` opens read-only with a warning; `tables-as-map-version-4` changed a known part's shape and cannot be opened |
| `invalid/` | Be refused; the tests list the problem code expected for each file |

## Files

- `valid/empty.dbts.json`: a diagram with nothing in it
- `valid/blog.dbts.json`: the example from `06-data-model.md`, with UUIDv7 ids
- `valid/every-field.dbts.json`: every field and every variant at least once
  (schemas, enums, both column type forms, every default kind, identity,
  expression index parts, composite keys, checks, records, all three
  relationship kinds, groups, notes, every layout map)

- `upgrade/blog-version-1.dbts.json`: `valid/blog.dbts.json` as format
  version 1 saved it; the shipped steps to version 2 (a relationship layout may
  carry `flow_reversed`, RL-04.2) and to version 3 must give
  `valid/blog.dbts.json` byte for byte
- `upgrade/blog-version-2.dbts.json`: `valid/blog.dbts.json` as format
  version 2 saved it; the shipped step to version 3 (every table layout gets
  `locked: false`, TB-14) must give `valid/blog.dbts.json` byte for byte

## The synthetic version 0

Format version 1 is the first real version. To prove the upgrade chain
(CR-06.2), the tests define a version 0 that never shipped, and a test-only
step from 0 to 1:

- a relationship's `kind` was called `cardinality`
- `settings.relationship_style` did not exist (the step adds `"labels"`)
- `layout.relationships` did not exist (the step adds an empty map)

`upgrade/blog-version-0.dbts.json` upgraded by that step and the shipped
ones must equal `valid/blog.dbts.json` byte for byte once written.
