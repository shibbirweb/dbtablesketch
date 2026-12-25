# 05 - Code mode (write the schema as DBML)

Status: draft (2026-11-29); parser decided 2026-12-19 (D15); criteria CM-01
to CM-14 in `acceptance/04-code-mode.md` (2026-12-19)

Users can design by writing DBML in a code editor, with the diagram updating
live beside it. Canvas editing and code editing work on the same diagram, so
people who prefer to draw and people who prefer to type can share one
diagram.

## User experience

- CM-01 Split view: code editor on the left, diagram on the right, or the
  other way round by a choice in Preferences (owner, 2026-12-25); a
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
- CM-13 Diagram settings chooses where the app writes relationships: as a
  `Ref` of their own (the default) or inline in the column (owner,
  2026-12-25). Both forms are read either way
- CM-14 The code starts with a comment that shows the syntax, until the
  person changes or deletes it (owner, 2026-12-25)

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
- Code to model: the editor sends text changes to the worker after a
  300 ms pause; the core re-parses (a full re-parse to start with) and
  emits a model patch; the canvas applies it as one undo step. Ids are
  matched by qualified name, and an object renamed in place keeps its id,
  so positions survive a rename.
- Model to code: a canvas edit becomes a model change; the core turns it into
  minimal text edits on the syntax tree (insert one column line, rename one
  identifier) and sends them to the editor. Untouched code, including
  comments, stays as written.
- The user's DBML text is stored in the document (`dbml_text`, null until
  the first edit in the code editor), so comments and formatting survive a
  save and reload; the schema stays the source of truth, and a text that
  disagrees with it is written again by the writer when the text is first
  asked for after an open.
- Canvas-only data (positions, sizes, colors not in DBML, collapsed state)
  is stored in the diagram document, not in the DBML text. DBML `headercolor`
  and TableGroup colors map to table and group colors both ways.
- While the code has errors, the diagram keeps its last valid state and
  canvas edits to the schema are paused (with a message) so the two views
  cannot drift apart. Moving tables still works. Only what the model
  cannot hold is an error; other problems stay in the Issues panel.
- A `Project` block's name and note are the diagram's name and
  description; its `database_type` is read on open and import only, never
  applied while typing.

## Libraries

- Code editor: CodeMirror 6 (MIT). Light and modular, so it fits the memory
  goal (Monaco is much heavier). Autocomplete, lint markers, folding, search
  and themes are built-in extensions. Wrap it in a small Svelte component,
  loaded as its own chunk the first time Code or Split is chosen, with its
  own `codeEditor` size budget.
- Highlighting: a Lezer grammar for DBML (CodeMirror's parser system), only
  for colors and folding; the real parsing happens in the Rust core.
- DBML parser: our own lossless parser in Rust in the core crate, in
  `core.wasm` (decided 2026-12-19 by spike #308, D15,
  `archive/dbml-rs-spike/findings.md`), on `logos` for the lexer and
  `rowan` for the lossless tree (both MIT OR Apache-2.0). The official
  `@dbml/core` (JS, Apache-2.0) and the `dbml-rs` crate (MIT OR
  Apache-2.0) are references for behavior and test cases only: `dbml-rs`
  misses a quarter of the Phase 2 constructs, keeps no comments, has no
  error recovery and would not fit the `core.wasm` size budget.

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
