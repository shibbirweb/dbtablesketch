# 05 - Code mode (write the schema as DBML)

Status: draft (2026-11-29)

Users can design by writing DBML in a code editor, with the diagram updating
live beside it. Canvas editing and code editing work on the same diagram, so
people who prefer to draw and people who prefer to type can share one
diagram.

## User experience

- CM-01 Split view: code editor on the left, diagram on the right; a
  collapse button hides the editor
- CM-02 View switch: Canvas only, Code only, Split
- CM-03 Live sync from code: typing updates the diagram after a short pause
  (debounced, parsed in the WASM worker)
- CM-04 Live sync from canvas: adding a table, renaming a column or drawing a
  relationship on the canvas updates the code, keeping the user's comments
  and formatting
- CM-05 Errors shown inline with line and column, plus an error list; the
  diagram keeps the last valid state while the code has errors
- CM-06 Syntax highlighting, autocomplete (keywords, settings, table and
  column names in `Ref`s, data types for the chosen database), bracket
  matching, code folding, find and replace, comment toggle
- CM-07 Click a table on the canvas to jump to its code; place the cursor in
  a table's code to highlight it on the canvas
- CM-08 Format document (consistent indentation and spacing)
- CM-09 Import fills the editor: SQL, Rails or JSON imports are converted to
  DBML text
- CM-10 Export the DBML as a `.dbml` file
- CM-11 Shareable link with the DBML in the URL (`#dbml=`), works in static
  mode
- CM-12 Diagram shows relationship names on lines and cardinality labels at
  the ends (`1`, `0..*`, `1..*`)

## DBML coverage

From the official DBML language specification (checked 2026-11-29).

Phase 2 (core)
- Project block: name, `database_type`, Note
- Tables: `Table name`, schema prefix (`schema.table`), alias
  (`Table users as U`), settings (`headercolor`, note)
- Columns: name, type (with params), settings: `pk` / `primary key`,
  `null` / `not null`, `unique`, `increment`, `default` (number, `'string'`,
  `` `expression` ``, true / false / null), `note`, inline `ref`, `check`
- Indexes block: single, composite, expression indexes, `[desc]` / `[asc]`,
  settings `pk`, `unique`, `name`, `type` (btree, hash), `note`
- Checks block: table-level check constraints with `name`
- Relationships: `Ref` long and short form, named refs, operators `<` (one
  to many), `>` (many to one), `-` (one to one), `<>` (many to many),
  optional side marker `?` on either side (`?>`, `<?`, nullable FK, shown as
  `0..`), composite refs, cross-schema refs, settings `delete` and `update`
  (cascade, restrict, set null, set default, no action), `color`
- Enums: with schema prefix and value notes
- Notes: project, table, column, index, relationship notes; multi-line
  strings
- Sticky notes: `Note name { '...' }` blocks
- TableGroup: name, members, color, note
- Records: sample data rows per table (CSV-style values, type-checked)
- Comments: `//` and `/* */`

Phase 5 (advanced)
- TablePartial (reusable fields with `~partial_name`)
- DiagramView (saved focused views)
- Custom properties and metadata blocks, Inactive refs, front matter
- Module system (imports across files)
- Data lineage (`Dependency` blocks) and system architecture elements

## How sync works (design)

- The diagram model in the Rust core stays the single source of truth for
  the schema. Code and canvas are two views of it.
- The core has a DBML parser that builds a lossless syntax tree (keeps
  comments, whitespace and formatting), in the style of rust-analyzer's
  `rowan` crate.
- Code to model: the editor sends text changes to the worker; the core
  re-parses (incrementally where possible) and emits a model patch; the
  canvas applies it.
- Model to code: a canvas edit becomes a model change; the core turns it into
  minimal text edits on the syntax tree (insert one column line, rename one
  identifier) and sends them to the editor. Untouched code, including
  comments, stays as written.
- Canvas-only data (positions, sizes, colors not in DBML, collapsed state)
  is stored in the diagram document, not in the DBML text. DBML `headercolor`
  and TableGroup colors map to table and group colors both ways.
- While the code has errors, canvas edits to the schema are paused (with a
  message) so the two views cannot drift apart. Moving tables still works.

## Libraries

- Code editor: CodeMirror 6 (MIT). Light and modular, so it fits the memory
  goal (Monaco is much heavier). Autocomplete, lint markers, folding, search
  and themes are built-in extensions. Wrap it in a small Svelte component.
- Highlighting: a Lezer grammar for DBML (CodeMirror's parser system), only
  for colors and folding; the real parsing happens in the Rust core.
- DBML parser: written in Rust in the core crate (`import.wasm` or
  `core.wasm`, decided by the size spike). The official `@dbml/core` (JS,
  Apache-2.0) is the reference for behavior and test cases. Existing Rust
  crate `dbml-rs` (v1.0.1, MIT OR Apache-2.0,
  https://github.com/apskhem/dbml-rs) is a candidate to evaluate: check its
  spec coverage (optional `?` refs, Records, checks) and whether it keeps
  comments and formatting, which the canvas-to-code sync needs. If it does
  not, write our own lossless parser and use `dbml-rs` and `@dbml/core` as
  references.

## Effect on other docs

- Data model must hold everything DBML can express: schemas
  (namespaces), check constraints, relationship names, optional sides, on
  delete / on update, many-to-many, project notes, records (sample data),
  index sort order and expressions, enum value notes
- Export: SQL exports can include records as INSERT statements (optional)
- Shortcuts: code editor keys apply only while the editor has focus (same
  rule as NV-09)

## Sources

- The official DBML language specification: core syntax, enrichment and
  visualization, language basics, module system, data lineage and system
  architecture pages
- A split-view editor screenshot shared by the user (2026-11-29)
