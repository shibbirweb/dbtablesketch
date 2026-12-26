# 09 - Core interface (UI to core messages)

Status: draft (2026-11-29)

How the Svelte UI talks to the core that owns the diagram. The UI is built
first on a temporary TypeScript core (D14), then the Rust core compiled to
WASM replaces it behind this exact interface. Both run in a Web Worker, so
the UI never notices the swap.

## Rules

1. The core owns the diagram document (`06-data-model.md`). The UI never
   holds or changes the document itself; it sends requests and applies the
   changes the core announces.
2. Every call is async and message-based (request in, response out, events
   pushed), exactly as it works across a Web Worker boundary.
3. The UI keeps only what it needs to draw: a light position index of every
   object, and full render data for what is on screen.
4. One protocol, two implementations (TypeScript now, Rust later), proven
   identical by one shared conformance test suite.
5. Everything that changes the schema or layout goes through `apply`, so
   undo, redo, autosave, validation and live editing all see every
   change.

## Pieces

```
Main thread                                   Web Worker
+-------------------------------+             +------------------------------+
| Svelte UI, Svelte Flow canvas |   messages  | Core (TS now, Rust WASM later)|
| CoreClient (typed, promises)  | <---------> | document, undo history,       |
| StorageAdapter                |             | validation, import, export,  |
| (browser, file, server)       |             | layout, search, DBML         |
+-------------------------------+             +------------------------------+
```

- `CoreClient` (TypeScript, main thread): one typed function per request,
  returns promises, exposes events as Svelte stores
- Core (worker): handles requests, keeps the document and history, emits
  events
- `StorageAdapter` (main thread): saves and loads document bytes; the core
  never touches storage directly (see Persistence)

Types live in a workspace package, `packages/core-protocol`. During the UI
phase the TypeScript types there were the source of truth; since the Rust
core's last CR-03 task (2026-12-13) the Rust types are: they generate every
protocol type with `ts-rs` (decided 2026-11-29), written as committed `.ts`
files into `packages/core-protocol`, and CI checks the two match. What stays
written in TypeScript is what no Rust type describes: the request map
(`RequestMap`, naming each request's generated payload and result) and the
event map (`EventMap`), the envelope's message types (generic over the
request and event names), the names derived from them, the runtime lists
checked against them (`requestTypes`, `eventTypes`, `errorCodes`) and the
palette. A change to a protocol type starts in the Rust core and is
regenerated. `ts-rs` sits behind the core's optional
`typescript` feature, so neither WebAssembly module carries it. The files go
to `packages/core-protocol/src/generated/` (one per type) and the
package's own files re-export them under their usual names;
`bun scripts/ci/generated-protocol-types.ts --write` regenerates them, and
the CI step "Protocol types match their Rust source (CR-03.13)" runs the
same script without `--write`, failing when a fresh generation differs.

## Message envelope

```ts
// UI -> core
{ v: 1, id: 42, type: "apply", payload: { ... } }

// core -> UI, response to id 42
{ v: 1, id: 42, ok: true, revision: 108, result: { ... } }
{ v: 1, id: 42, ok: false, error: { code: "not_found", message: "Table t-9 does not exist", details: { id: "t-9" } } }

// core -> UI, pushed event (no id)
{ v: 1, event: "changed", revision: 108, payload: { ... } }
```

- `v`: protocol version
- `id`: request number chosen by the client, echoed in the response
- `revision`: the document revision after the request; increases by one per
  applied change, so the UI can ignore anything older than what it has
- Large data (file bytes, export output) travels as transferable
  `ArrayBuffer`s, not copied strings

Error codes: `invalid_request`, `invalid_op`, `not_found`, `conflict`,
`parse_error`, `unsupported`, `too_large`, `cancelled`, `no_document`,
`internal`.

## Session requests

| Request | Payload | Result |
| --- | --- | --- |
| `hello` | `{ client_version }` | `{ core: "ts", "rust" or "stub" (the conformance harness's own test core), core_version, protocol_version, capabilities }` |
| `new` | `{ name, dialect, settings? }` | `{ document_id }` |
| `open` | `{ bytes, format?, name? }` (our JSON, SQL, DBML, Rails; detected when omitted; `name` names a diagram made from another format, added 2026-11-30) | `{ document_id, warnings, read_only }` (`read_only` for a file from a newer `format_version`, CR-06.3) |
| `close` | | |
| `serialize` | `{ format: "dbtablesketch", mark_saved? }` | `{ bytes }` (pretty JSON, stable key order); `mark_saved` defaults to true, false is for recovery drafts (added 2026-11-30). Waits a short time for the DBML text to follow the diagram (Code mode) |
| `stats` | | `{ wasm_memory_bytes, core_heap_bytes?, tables, columns, relationships, revision }` (for the memory panel, D12; core_heap_bytes only from the TypeScript core) |
| `diagram.summary` | | `{ document_id, name, dialect, relationship_style, read_only, tables, columns, relationships, groups, notes }` (for the diagram list and the title bar; added 2026-11-30; `relationship_style`, the line notation the canvas draws, added 2026-12-01, RL-10) |
| `cancel` | `{ job_id }` | |

A document opened with `read_only: true` can be viewed, searched and
exported, but `apply`, `undo`, `redo`, `import.apply` and `serialize` fail
with `unsupported`, so the app never overwrites fields it does not know
(`06-data-model.md`, File format).

`capabilities` lists what the core supports, so the TypeScript core can
start small and the UI hides what it cannot do yet (settled 2026-11-30):
every supported request by its name (`apply`, `viewport.set`), `op:<name>`
for every supported operation (`op:table.add`), and `open:<format>`,
`serialize:<format>`, `import:<format>` and `export:<format>` per format
(`import:dbml`); code mode is there when `dbml.edit` is. A
known request or operation the core does not support fails with
`unsupported`; an unknown one with `invalid_request` (request) or
`invalid_op` (operation).

Session details (settled 2026-11-30, while building the TypeScript core):
- `new` and `open` start at revision 0 with empty history and `dirty`
  false, and announce `history` and `dirty`
- `serialize` marks the current revision as saved, so `dirty` clears (there
  is no separate "mark saved" request); saving the same document twice gives
  the same bytes. With `mark_saved: false` it only returns the bytes and
  leaves `dirty` and the saved revision alone: the app writes recovery drafts
  that way shortly after every change (PG-08.3), so the leave-page prompt
  and the save state stay right. A read-only document refuses both forms
- Requests that need a document (everything except `hello`, `new`, `open`,
  `close`, `cancel`, `view.set` and `catalog.get`) fail with `no_document`
  when none is open
- `open` refuses bytes that are not JSON or a diagram file that breaks the
  file format with `parse_error`, and a format it cannot open (not ours, or
  a newer version it cannot read) with `unsupported`; `details.problems`
  lists where (`/schema/tables/0/name: must be string`)
- `meta.updated_at` and `meta.app_version` are stamped on every change
  (including undo and redo), never on `serialize`
- Bytes sent to the worker are transferred, so the caller's `ArrayBuffer`
  is empty afterwards

## Editing: `apply`

All changes go through one request with a batch of operations. A batch is
atomic (all or nothing) and is one undo step.

```json
{
  "type": "apply",
  "payload": {
    "label": "Add column",
    "merge_key": null,
    "ops": [
      { "op": "column.add", "table_id": "t-users", "index": 2,
        "column": { "id": "c-new", "name": "email",
                    "type": { "name": "varchar", "params": [255], "array_dims": 0 },
                    "nullable": false } }
    ]
  }
}
```

- The client creates ids (UUIDv7) for new objects, so it can focus the new
  name input at once; the core rejects duplicates
- Omitted fields take defaults from the data model and diagram settings
- `merge_key`: consecutive batches with the same key merge into one undo
  step (nudging with arrow keys, dragging a color or size slider). Name
  fields do not need it: they commit once, on Enter or blur
- Result: `{ revision, issues_changed }`; the actual changes arrive as a
  `changed` event, the same way every other change does. A batch with a
  `dialect.change` also returns `dialect_change`, its report (see the
  operation rules below)
- The core sends `changed`, `history` and `dirty` before the response, so
  the UI holds the change when the request's promise resolves
- An empty `ops` list fails with `invalid_request`. A failing operation
  rolls the whole batch back and its error carries `details.op_index`
  (settled 2026-11-30)
- Defaults for new objects (settled 2026-11-30): columns are not null,
  not keys, no default, no comment; tables have no schema, group or
  comment; relationships have no name, both ends required, no actions; a
  new table without `position` is placed at 0, 0 with the default width.
  A new table without `color` takes the diagram's `default_table_color`
  (DM-05): with `auto`, the palette color after the last table's in the 12
  table colors (tables without one, or with a color outside the palette,
  are passed over; blue with none), so new tables are never grey; with a
  hex color, that color (TB-04.3, added 2026-12-02; `nextTableColor` and
  `tableColorPalette` in the protocol package).
  A new column without `type` (in `column.add` or `table.add`) takes the
  diagram's `default_column_type` setting (CO-18.2, added 2026-11-30)

### A link's operations: `patch.apply`

`patch.apply { ops, label, snap_step? }` applies the operations of a `#patch=`
link (PG-04.3, settled 2026-12-24) to an open diagram without objects, as one
undo step, and answers as `apply` does. Unlike `apply` it takes the ids as the
link's writer chose them, which may look like names (`"id": "users"`):

- Every object the operations make gets a new id from the core, and every
  field that names an id is changed with it: `id`, `ids`, `*_id`, `*_ids`, the
  `columns` of `records` and both sides of an `id_map`. A name, a comment or a
  value with the same text stays
- An operation that names an id no operation before it made fails with
  `not_found`, one that makes an id a second time with `conflict`, also after
  that object was deleted. Every failure carries `details.op_index` (from 0),
  tells the link's own ids and leaves the diagram as it was
- Every operation is taken but `document.replace` and `objects.paste`, which
  carry whole documents with ids of their own (`invalid_request`); so are an
  empty list and a diagram that has objects
- Tables and notes the link gives no position (in the operation or by a later
  `layout.move`) are laid out in the same step as `layout.auto` does, rounded
  to `snap_step`, and placed as one block beside the tables they are related
  to, else right of the others, as an import is (CV-06). A copy of a table
  counts as placed when its source is
- The core never sees the link's text, so the app checks its size and that it
  is not nested deeper than JSON messages may be. The TypeScript core answers
  `unsupported`

### Operations

| Group | Operations |
| --- | --- |
| Diagram | `diagram.update` (name, description), `settings.update`, `dialect.change` (converts types, returns a report), `document.replace` (the whole document, added 2026-12-23, VH-04.2) |
| Schemas, enums | `schema.add`, `schema.update`, `schema.delete`; `enum.add`, `enum.update`, `enum.delete` |
| Tables | `table.add`, `table.update` (name, comment, color, alias, schema), `table.delete` (removes its relationships), `table.duplicate` |
| Columns | `column.add`, `column.update`, `column.delete` (removes its index parts and relationships), `column.move` (reorder) |
| Indexes, checks | `index.add`, `index.update`, `index.delete`, `index.move`; `check.add`, `check.update`, `check.delete` |
| Relationships | `relationship.add`, `relationship.update` (kind, optional sides, on delete / update, name, color), `relationship.swap`, `relationship.delete` |
| Groups | `group.add` (with member ids), `group.update`, `group.delete` (`keep_members` or `delete_members`), `group.set_members`, `group.move` (reorder, added 2026-12-02, GR-10.1) |
| Notes | `note.add`, `note.update`, `note.delete` |
| Records | `records.set` (whole table), `records.update_cells` |
| Layout | `layout.move` (many ids with x, y), `layout.resize`, `layout.collapse`, `layout.bend` (a relationship line's bend point, or null to reset it; added 2026-12-01, RL-09.2), `layout.route` (a line shaped by hand, or null to reset it; added 2026-12-04, RL-12), `layout.flow` (reverses which way a selected line's dashes flow; added 2026-12-02, RL-04.2), `layout.lock` (locks tables in place; added 2026-12-04, TB-14) |
| Bulk | `objects.delete` (mixed ids), `objects.recolor`, `objects.paste` (clipboard payload at a position) |

Update operations carry only the fields that change:
`{ "op": "column.update", "id": "c-new", "set": { "nullable": true } }`.

Operation rules (settled 2026-11-30, while building the TypeScript core):
- Deleting cascades to what depends on the object: a table takes its
  relationships and layout; a column its index parts (an index left with
  none goes too), relationships and sample data values; a group its layout,
  and with `delete_members` its tables and notes (`keep_members` moves them
  out); a schema moves its tables and enums to the default schema; an enum
  still used by a column is refused with `conflict` (`details.column_ids`)
- `table.duplicate` needs a new id in `id_map` for every column, index and
  check (else `invalid_op`); the copy is named like a paste (`_copy`,
  `_copy_2`, SE-03.1), keeps its schema and group, and without `position` lands 40
  right and below its source. Relationships are not copied
- `group.add` without a layout entry surrounds its members with 40 of
  padding (400 by 300 at 0, 0 when it has none); members leave any group
  they were in. `group.set_members` makes the listed tables and notes the
  only members
- `note.add` defaults: no name, empty text, the `yellow` note color, `m`
  text, 220 by 140 at `position` or 0, 0
- `check.add` takes a table or column id as `parent_id`; a check's expression
  is never empty (`invalid_op`)
- `column.update` with a new `name` writes it in the table's checks too
  (added 2026-12-24, CO-20.6)
- `records.set` and `records.update_cells` keep one value per records
  column in every row and only name the table's own columns
- `objects.delete` takes any deletable ids (tables, columns, indexes,
  checks, relationships, groups with their members kept, notes, schemas,
  enums); all must exist when it starts, and objects an earlier delete in
  the same operation removed are skipped. `objects.recolor` takes a hex
  color or null for tables, groups and relationships, and a note color name
  for notes
- `layout.bend { id, bend: { dx, dy } | null }` sets `layout.relationships[id].bend`, or with
  null puts the line back on its automatic route. It changes only the layout, so it never marks
  the schema as changed, and touches the relationship and both its tables, so the line comes
  back in `changed.upserted` (added 2026-12-01, RL-09.2)
- `layout.route { id, route: { from_side, to_side, vertical_xs, horizontal_ys } | null }` sets
  `layout.relationships[id].route`, a line shaped by hand (`06-data-model.md`, Layout section),
  rounding every x and y to a whole number; or with null puts the line back on its automatic
  route. Sides are `left` or `right` and `horizontal_ys` has one entry fewer than `vertical_xs`
  (none when it is empty); anything else fails with `invalid_op`. Like `layout.bend` it changes
  only the layout, is one undo step and brings the line back in `changed.upserted` (added
  2026-12-04, RL-12, file format version 4)
- A line has a bend or a route, never both (decided 2026-12-04, from the design preview):
  setting one removes the other, and either operation with null (Reset line) removes both and
  keeps a reversed flow, so a reset line always ends on its automatic route
- `layout.flow { id, reversed }` sets `layout.relationships[id].flow_reversed` to true, or with
  false removes it; an entry left with no `bend`, `route` or `flow_reversed` is removed, and
  `layout.bend` with null keeps a reversed flow. Like `layout.bend` it changes only the layout
  and brings the line back in `changed.upserted`, whose render data carries `flow_reversed`
  (added 2026-12-02, RL-04.2, file format version 2)
- `layout.lock { ids, locked }` sets `layout.tables[id].locked` on every listed table, as one
  undo step; ids that are not tables fail (locking a group locks its tables, which the UI
  lists). It changes only the layout. The index and the render data carry `locked`. Copies
  (`table.duplicate`, `objects.paste`) always come out unlocked (added 2026-12-04, TB-14, file
  format version 3)
- One primary key per table (added 2026-12-01, IX-02.2): `index.add` of a `primary` index,
  `index.update` to `kind: "primary"` and `column.update` with `primary_key: true` fail with
  `conflict` when the table already has a primary key (a flagged column or a primary index),
  with a message naming the table and the key it has. A batch that takes the old key off first
  passes. Files opened with two keep them, and validation reports `multiple_primary_keys`
- One identity column per table on SQL Server (added 2026-12-26, CO-07): `column.add` and
  `column.update` keep `auto_increment` and `identity` in step, whichever of them a request sets
  (`auto_increment` decides when it sets both): on is `true` with the seed and increment given,
  else 1 and 1, off is `false` with null. Turning it on fails with `conflict` when the type
  cannot count (the catalog types with `identity`, a decimal only with scale 0) or another column
  of the table is an identity; a new type that cannot count turns it off. `table.add` and
  `objects.paste` fill in the missing field and refuse nothing; validation reports
  `multiple_identity_columns`
- `dialect.change { dialect }` switches the diagram's dialect and converts it, as the design
  preview's dialect switch does (DB-14.1, added 2026-12-04). Every column type becomes the
  other dialect's nearest type from a registry of mappings per dialect pair, which follows the
  preview's lists (PostgreSQL `uuid` is `char(36)` on MySQL, `timestamptz` is `datetime`,
  `jsonb` is `json`; MySQL `int` is `integer`, `tinyint(1)` is `boolean`, `char(36)` is
  `uuid`); parameters are kept unless the mapping gives its own, and an integer type drops a
  MySQL display width (`int(11)` is `integer`). A type with no mapping is kept as it is. Known
  default functions are rewritten (`now()` and `CURRENT_TIMESTAMP`, ignoring case). Going to
  a dialect with named enums (PostgreSQL), each column's own values become a named enum of
  its own, `<table>_<column>` (`_2` and on while the name is taken, ignoring case); going to
  one without (MySQL, MariaDB), a column using a named enum gets its values as `enum(...)`
  and the named enums are removed. The diagram's `default_column_type` is converted too, and
  auto increment, unsigned and every other column field are kept. It is one undo step; the
  same dialect changes nothing, and a pair with no conversion (SQL Server, SQLite) fails with
  `unsupported`.
- The `apply` result of a batch with a `dialect.change` carries `dialect_change: { from, to,
  columns_without_exact_match }`, one entry per column whose type had no exact match:
  `{ table_id, column_id, table_name, column_name, old_type, new_type }`, types as people
  read them (`uuid`, `char(36)`, `text[]`, an enum's name). No exact match means the new type
  holds less or means something else (`uuid` as `char(36)`, `timestamptz` as `datetime`, a
  `set` as a named enum), the dialect does not know the type (kept), or it has array brackets
  the new type does not take (DB-14.2). From SQL Server an identity becomes `auto_increment` and
  is listed when its seed or increment is not 1 (`int identity(100,5)` as `int auto_increment`);
  to SQL Server `auto_increment` becomes an identity of 1 and 1. A column whose new type cannot
  count there (a decimal on MySQL, a float on SQL Server) stops counting and is listed (CO-07.6,
  added 2026-12-26)

- `document.replace { json }` gives the open diagram everything the text of a `.dbts.json` file
  holds, its name, dialect, settings, layout and `meta.created_at` too, but keeps the open
  diagram's id (Restore version, VH-04, added 2026-12-23). The text is read as `open` reads a
  file: an older format version is upgraded, and a damaged or unknown one fails with the same
  code, message and `details.problem`. One of a newer format version that `open` would show
  read-only fails with `unsupported` ("This version was tagged by a newer app."). It is one undo
  step. Every id of the old and of the new document is touched, so `changed` lists what went in
  `removed` and every table, group and note there is now in `index`, and the schema counts as
  changed

Canvas drags are local to Svelte Flow while dragging; one `layout.move` is
sent when the drag ends, so a drag is one undo step and costs one message.

## History

| Request | Result |
| --- | --- |
| `undo` | `{ revision }` or `invalid_request` when nothing to undo |
| `redo` | same |

The `history` event reports `{ can_undo, can_redo, undo_label, redo_label }`
for the Edit menu and tooltips ("Undo Add column").

## Viewing: viewport subscription

The core sends only what the canvas needs.

| Request | Payload | Result |
| --- | --- | --- |
| `index.get` | | Light index of every object: `{ id, kind, name, x, y, w, h, group_id, color, collapsed, column_count, keys_h }` (for culling, minimap, fit to view, lasso, select all, keyboard order, the tables panel and its search). `name` is the table or group name; for notes, the first line of text, cut to 40 characters. `schema_name` is the schema shown before a table's name, null in the default schema, in a dialect without schemas and for other objects; table render data has it at every level of detail (added 2026-12-24, DB-09.3). `color` is a table's or group's color (hex or null) or a note's color name, for lists of many objects such as the several-tables Inspector (added 2026-12-02, SE-06.2); `collapsed` says a table or group is drawn as its header only (added 2026-12-02, TB-13.1, for the Inspector); `column_count` is a table's number of columns, 0 for groups and notes (added 2026-12-02, for the Tables list's closed rows, which show it as the design preview does); `keys_h` is a table's height with only its primary and foreign key columns, as Keys only draws it, with the same Show comments setting as `h` (`h` when collapsed, 0 for groups and notes; added 2026-12-04, CV-04 and CV-22, so the minimap sizes its bounds and group regions from the tables as drawn) |
| `viewport.set` | `{ rect, zoom, detail }` | Render data at `detail` for objects in `rect`, every relationship touching them, and stubs for off-screen relationship ends (see below); the core then keeps pushing updates for objects in `rect` |
| `object.get` | `{ id }` | Full detail of one object (side panel, inspector) |
| `enums.get` | | `{ enums }`: every named enum type in full (`{ id, schema_id, name, values, comment }`, in the diagram's order), each with `column_count`, the number of columns using it, for the type picker's Enums group and the Tables list's values row, which renames it and edits the values every column using it shares (added 2026-12-04, CO-09.5). The UI asks again after a `changed` event with `schema_changed` |
| `schemas.get` | | `{ default_name, schemas }`: the dialect's default schema (`public`, `dbo`; null in a dialect without schemas) and every schema outside it (`{ id, name, comment }`, in the diagram's order), each with `table_count`, for the Schema field (added 2026-12-24, DB-09.1). The UI asks again after a `changed` event with `schema_changed` |
| `render.get` | `{ scope: "all" or { ids }, detail }` | Render data for the scope with no subscription and no culling (image and SVG export, docs PDF); reports `progress` for large scopes |
| `view.set` | `{ show_comments }` | `{}`; view options that change the drawn sizes, kept for the session (across `new` and `open`). `show_comments` draws every comment under its row and the table comment under its header (CO-12.3, added 2026-12-01), so table heights in the index and render data grow; the UI asks for `index.get` and `viewport.set` again after it |
| `search` | `{ query, limit, match? }` | Matches over tables and columns with ids (command palette, search). `match` is `fuzzy` (the default) or `contains`, which keeps only names that hold the query as written, ignoring case, for the Tables list search (added 2026-12-04, NV-07.2, as the design preview matches) |

`rect` is chosen by the UI and already includes its margin around the
view. `detail` is chosen by the UI too (`11-ui-architecture.md` owns the
zoom cut-offs), so both cores render exactly the level they are asked for.

Render data depends on the level of detail (D11), three levels:
- `full` (above about 50% zoom): columns with name, type, key, nullable,
  comment flag and comment text (CO-12.1, added 2026-12-01), indexes and
  relationship anchor points
- `keys` (about 25% to 50%): name, color and only the primary and foreign
  key columns, with their anchors
- `compact` (below about 25%): `{ id, name, color, w, h, column_count,
  relationship_count }`

At every level, table render data includes `collapsed`, `column_count`,
`relationship_count` (for accessible names), `comment` (the table comment,
for Show comments; added 2026-12-01) and `group_id` (or null; the
canvas makes a table a child of its group's node, SPIKE-01), and each
relationship end says
which column it uses. The UI attaches an end to that column's handle when
the column is drawn, otherwise to the table's own handle.

Stubs: a relationship touching an object in `rect` is sent even when its
other table is outside, and that other table comes with it as `compact`
render data marked `stub: true`. The canvas needs both ends of a line to
draw it. A stub is replaced by normal render data once its table enters
`rect`.

Viewing details (settled 2026-11-30, while building the TypeScript core):
- An object is in `rect` when its box meets the rectangle; a group comes
  along whenever one of its members does
- Table render data's `h` is always the table's full height (header plus
  one row per column, the header only when collapsed), at every level of
  detail, so a table keeps its place and size when the level changes; the
  canvas draws its own rows. The heights are the canvas's own geometry
  (header 34, row 26, no row for a table without columns, as the design
  preview draws it (CV-19, 2026-12-02); `11-ui-architecture.md`,
  Performance rules), so the index boxes match the drawn tables (settled
  2026-11-30). With `show_comments` (`view.set`), a table with a comment
  adds one comment line (18) under the header and every column with a
  comment adds one under its row; the canvas draws each comment on one
  line, cut with an ellipsis, so the height never depends on text width
  (added 2026-12-01)
- At `keys`, a key column is a primary key (its flag or a part of a primary
  index) or a foreign key (a `from` column of any relationship)
- Column render data carries `indexed`: the column alone makes a plain index, the Index key
  type, so the canvas shows its icon (added 2026-12-01, IX-01.1). It also carries
  `enum_values`: an enum or set column's values (its own on MySQL, its named enum's on
  PostgreSQL), null for any other type, and its `type` writes inline values without spaces
  (`enum('draft','paid')`, `enum()` with no values yet), as the design preview draws them (added 2026-12-02, CV-19). It also carries `auto_increment` and `default` for the canvas's AI and `=` badges, `checks` (the expressions of the column's own checks) for its check badge (added 2026-12-24, CO-20.3), `identity` (`{ seed, increment }`, only on a SQL Server identity column, left out for every other) for the AI badge's tooltip (added 2026-12-26, CO-07.3), and on MySQL and MariaDB `type` ends in `unsigned` for an unsigned column (added 2026-12-02, CO-04.3, the preview's). Relationship render data
  carries `bend` (`{ dx, dy }` or null), the bend point from `layout.relationships`, so the
  canvas routes the line through it (added 2026-12-01, RL-09.2), and `route` (the hand-shaped
  route as stored, or null; added 2026-12-04, RL-12)
- An index without a name is shown as `<table>_<columns>_<index|unique|pkey>`
- `render.get` includes relationships only between tables in the scope,
  and no stubs. Unknown ids fail with `not_found`
- `object.get` serves tables, relationships, groups and notes; other ids
  fail with `not_found`
- `changed.upserted` holds render data at the subscribed `detail` for the
  touched tables, groups and notes in `rect`, with the relationships
  touching them (and stubs for their far ends). `new` and `open` end the
  subscription until the next `viewport.set`
- `search` ranks an exact name, then names that start with the query, then
  names that contain it, then names that hold its letters in order; a table
  ranks just above a column with the same score. `users.em` searches
  columns by table and column name. Scores run from 0 to 1. With
  `match: "contains"` only names holding the query count, ranked the same
  way, and a dot is matched as written. Where the dialect has schemas, a
  query with a dot also reads a table outside the default schema with its
  schema before it: `core.` and `core.users` find the table and
  `core.users.em` its column, with every `match` (added 2026-12-24, DB-09.3)

## Events (core to UI)

| Event | Payload | Used for |
| --- | --- | --- |
| `changed` | `{ revision, ids: [every object the change touched, visible or not], upserted: [render data of changed objects in the view rectangle], index: [index entries that changed, in the order of `index.get`], removed: [ids], schema_changed: bool, counts?: { tables, columns, relationships } }` (`counts` when `schema_changed`) | redraw, minimap, side panel refresh (by `ids`), status bar counts |
| `history` | `{ can_undo, can_redo, undo_label, redo_label }` | Edit menu, shortcuts |
| `issues` | `{ errors: [...], warnings: [...] }`, each `{ code, message, object_ids, suggested_link? }` (`suggested_link`, `{ table_id, column_id }`, only on `id_column_without_relationship`, added 2026-12-12, EX-12.4; debounced; sent on `new` and `open`, then whenever they change) | issue list, badges on tables |
| `dirty` | `{ dirty, since_revision }` | Save button state, autosave, leave-page warning |
| `progress` | `{ job_id, label, done, total }` | import, auto layout, export of big diagrams |
| `log` | `{ level, message }` | debug panel (development builds) |

Events are batched: the core sends at most one `changed` per animation frame
worth of work.

## Import

| Request | Payload | Result |
| --- | --- | --- |
| `import.parse` | `{ bytes, format?, dialect? }` | `{ import_id, format, dialect, stats: { tables, columns, relationships, indexes, groups, notes }, warnings, skipped, conflicts: [table names that exist], conflicting_groups, conflicting_enums }` (nothing changed yet) |
| `import.apply` | `{ import_id, on_conflict: "keep_both" or "override", position?, snap_step? }` | `{ revision, created_ids }` (one undo step, IM-03) |
| `import.discard` | `{ import_id }` | |

Large imports report `progress` and can be cancelled.

Import details (settled 2026-11-30, while building the TypeScript core):
- Importers and exporters are registries (one entry per format), listed in
  `capabilities` as `import:<format>` and `export:<format>`. Detection asks
  the importers in order: our JSON (`"format": "dbtablesketch"`), then SQL
- `dialect` in the result is the dialect the input was read as: the one
  asked for, else detected from the text (MySQL, MariaDB or PostgreSQL signs), else
  the open diagram's. SQL reads MySQL, MariaDB (its own types, MySQL's
  syntax rules; DB-11) and PostgreSQL; asking for another dialect fails with `unsupported`. When it
  differs from the diagram's dialect, the first warning says so and types are
  kept as written; our own files are converted instead (below)
- Our own files take the diagram's dialect (IM-11.4, 2026-12-23): once read,
  their types, defaults and enums are converted as `dialect.change` converts a
  diagram, and `warnings` has one line, with no line number, for each column
  without an exact match: `users.email changed from uuid to char(36), the
  nearest MySQL type`, or `customers.tags keeps text[], which has no exact match
  in MySQL`. The result's `dialect` stays the file's own. For a pair without a
  conversion (SQL Server) types are kept with the warning above.
  `import.apply` converts again when the diagram's dialect changed in between.
  The file's name, dialect and settings are never applied
- `conflicting_groups` and `conflicting_enums` (IM-11.2) hold the names the
  diagram already has, groups by name and enums by schema and name. Groups clash
  in DBML too (#1050); enums only in our own files, since those of the other
  formats join the ones with the same name
- A file from a newer format version fails with `unsupported` and one message
  that names its version and the version this app reads; an invalid one with
  `parse_error`, its first problem and JSON path in the message and all of them
  in `details.problems` (IM-11.5)
- Inputs over 10 MB fail with `too_large` before any parsing (IM-06.2); a
  format that cannot be recognized fails with `parse_error`
- `warnings` and `skipped` are `{ line, ... }` entries sorted by line
  (`line` is null when no line applies). Statements that only set up a
  session (`SET`, `LOCK`, `GRANT`, ownership, sequences) are passed over
  without a log entry; views, triggers, functions, procedures, `INSERT`,
  `COPY` data and anything else not read are listed in `skipped`
- SQL is read as MySQL, MariaDB, PostgreSQL, SQLite or SQL Server (Azure SQL
  too, DB-15.4 to DB-15.6). A script of SQL Server is cut at its `GO` lines,
  and before a line that starts the next statement, since the `;` may be
  missing; `IF`, `BEGIN`, `PRINT` and `DECLARE` are passed over as a session's
  settings are. A type the script makes itself (`CREATE TYPE ... FROM`) is
  replaced by the type behind it, with one warning per type. A computed column
  becomes a plain one with a warning: of the type its `CONVERT` or `CAST`
  names, else `sql_variant`
- The input's bytes are UTF-8, or UTF-16 when they start with its byte order
  mark, as SQL Server Management Studio can save a script
- A foreign key to a table the input does not have is looked up on the
  canvas by name (IM-13, 2026-12-23): in the schema it is written with
  (PostgreSQL's `public`, SQLite's `main` and SQL Server's `dbo` are the
  diagram's own), else in
  the diagram's own schema, else the only table of that name in any. `warnings`
  has one line for each, with its line number: `Foreign key from orders to
  users links to the table on the canvas`, or why it was not imported (`Foreign
  key on orders refers to table users, which is not defined; ...`, `... which
  is on the canvas in 2 schemas; ...`, `Foreign key from orders to users names
  columns that do not exist (uuid); ...`, or another number of columns on each
  side). `stats.relationships` counts the links with the relationships inside
  the import. `open` has no canvas, so there each one is not defined
- `import.apply` looks these foreign keys up again on the diagram of that
  moment, without the tables Override deletes. A foreign key to a table the
  import has too always goes to the imported one. The links are made by the
  same `objects.paste`, in its `links_to_diagram`, so they are undone and
  redone with the import
- Parsing runs as a job: the first `progress` event (with its `job_id`)
  comes before any parsing, then one about every 20 ms of work, and a last
  one with `done` equal to `total`. `cancel { job_id }` makes the request
  fail with `cancelled`; so does `new`, `open` or `close` while it runs. A
  finished or unknown job id fails `cancel` with `not_found`
- `dbml` is read by the Rust core only (added 2026-12-23, #129), in
  `dbml.wasm` (D11); `core.wasm` lists the format and recognizes the text.
  The TypeScript core answers `unsupported` and does not list
  `import:dbml`, so the conformance suite skips its DBML check there
- `import.parse` works on a read-only diagram; `import.apply` refuses it
  with `unsupported`. Applying goes through `objects.paste` (Keep both
  names clashing tables `_copy`, and with `renames_clashes` the clashing groups
  and enums of our own files; Override deletes the clashing tables and groups,
  whose other members stay without a group, and gives a clashing enum the file's
  values and comment with `enum.update`, so it keeps its id, all in the same
  undo step)
- Where an import goes (CV-06, 2026-12-23): when it is applied, or opened as a
  new diagram, the tables of every format but our own are laid out by their
  relationships as `layout.auto` lays out a diagram of them alone, with the
  session's view; the parse only gives them a start order. Our own files keep
  their positions. The import then moves as one block: beside the box around
  the tables on the canvas it links to, 80 units away, on the first side of
  right, below, left and above where the block overlaps no table, group or
  note that stays (right and left level with that box's top, below and above
  with its left edge); without links, or with no side free, right of everything
  on the canvas, level with its top; in an empty diagram at (80, 80). It moves
  by whole steps of `snap_step`, as in `layout.auto` (whole units when null or
  left out), away from what it stands beside, so the space can be up to one
  step more. A `position` wins over all of this for the block's top left corner
- `open` of SQL makes a new diagram in the detected dialect, named `name`
  (default "Imported diagram"), with the import applied and no undo history;
  its `warnings` are the import log as text (`Line 12: ...`)

## Export

| Request | Payload | Result |
| --- | --- | --- |
| `export` | `{ format, scope: "all" or { ids }, options }` | `{ filename, mime, bytes }`; the bytes are a zip for formats of several files |

Formats from the core: `sql` (per dialect, optional `INSERT`s for records),
`laravel`, `laravel_blueprint`, `adonis`, `json` (our format), `dbml`,
`markdown_ai`.

Export details (settled 2026-11-30, while building the TypeScript core):
- The scope is cut like a copy (`clipboard.copy`): the chosen tables, groups
  (with their members) and notes, the relationships between chosen tables
  and the enums and schemas they use (EX-01.2). An unknown id fails with
  `not_found`, an empty list with `invalid_request`
- `sql` writes the diagram's own dialect (MySQL, PostgreSQL, and
  MariaDB with a writer of its own, DB-11.2; others fail with `unsupported`): schemas and enum types first
  (PostgreSQL), one `CREATE TABLE` per table with its keys, checks and
  indexes (PostgreSQL indexes and `COMMENT ON` right after the table), then
  `INSERT`s when `options.include_records` is true, then foreign keys as
  `ALTER TABLE`. File `<diagram>.sql`, `application/sql`
- `sql` options, each `true` or `false` (anything else fails with
  `invalid_request`; added 2026-12-06, core-handoff D16):
  `include_records` (default false), `include_drop_statements` (default
  false: `DROP TABLE IF EXISTS` for every table, in reverse order, then
  `DROP TYPE IF EXISTS` for every enum type the script creates, before the
  schemas; MySQL turns foreign key checks off around the drop, PostgreSQL
  adds `CASCADE`; schemas are never dropped), `include_comments` (default
  true; false leaves every table and column comment out) and
  `wrap_in_transaction` (default false: `BEGIN;` after the header,
  `COMMIT;` last; only where DDL runs in a transaction, PostgreSQL, and
  MySQL or MariaDB refuse it with `invalid_request`)
- An index without a name gets the generated name in SQL,
  `<table>_<columns>_<index|unique>` as the canvas shows it; one longer than the dialect allows
  (64 characters in MySQL and MariaDB, 63 in PostgreSQL) keeps its start and ends in `_` and
  the 8 hex digits of the FNV-1a hash of the whole name, so it is the same on every export and
  two long names that start alike still differ (added 2026-12-01, IX-05.1). Names the user gave
  are written as they are
- A format of several files (added 2026-12-23, EX-03) gives its exporter's
  list of paths and texts, and the request answers with one zip of them:
  `mime` is `application/zip`, `filename` the exporter's. The zip is written
  by the core itself: files stored without compression, in the exporter's
  order, names in UTF-8 with `/` between folders, each dated with the
  export's time in UTC (held between 1980 and 2107), so both cores give the
  same bytes. No files give an empty zip; more than 65,535 files or a path
  over 65,535 bytes fails with `too_large`
- Every format but `json` and `dbml` is written in `export.wasm` (added
  2026-12-23, D11; `sql` and `markdown_ai` since 2026-12-24). `core.wasm` lists them and checks the
  request (format, options, scope), then starts a job: it announces
  `progress` with a `job_id`, as an import does, and gives the host
  `{ job_id, request_id, format, scope, options, exported_at }` with the
  open document as its file's JSON, without indentation. What a format asks of its own options
  is checked where it is written. The import worker writes the export in one call, between the
  slices of a parse that is running, and the job answers with it. The answer
  and the failures are those of a core that has the exporter; `cancel`, or
  another diagram, makes the request fail with `cancelled`, and a module that
  cannot load or that stops makes it fail with `internal`
- Such a format can put its tables in the order of their foreign keys: each
  after the tables it names, the first in the document first among those
  that are free. In a cycle the first remaining table goes, and its foreign
  keys to tables still remaining are late: they are added once every table
  exists. A foreign key to its own table is never late, and a many-to-many
  relationship is no foreign key
- `laravel` writes Laravel 13 migrations (`<diagram>-laravel-migrations.zip`,
  EX-03; no options; added 2026-12-23) for MySQL, MariaDB, PostgreSQL and
  SQLite; other dialects fail with `unsupported`. The files are
  `database/migrations/<Y_m_d_His>_<what>.php`, one second apart from the
  export's time in UTC: `create_schemas_and_types` (PostgreSQL, when there
  are any), a `create_<table>_table` per table in the order above, and
  `add_foreign_keys` for late foreign keys. SQLite has no last file: its
  foreign keys may name a table that comes later. In a file name everything
  but small letters, digits and `_` is `_`, and a name used twice gets `_2`
- What Blueprint cannot write is a `DB::statement` with the SQL of the `sql`
  format: checks (on SQLite inside a raw column), enum types, an index with
  both a method and an order, length or expression, a MySQL index with a
  comment, and PostgreSQL's name of a primary key. A whole table is SQL when
  Laravel would split one of its names (at `.`, `->` or ` as `), or when a
  counting MySQL column has a key other than the primary one. A foreign key
  to its own table follows the table when the key it names is added late
- Indexes keep the names of the `sql` format. A unique column or a foreign
  key without a name gets Laravel's own, shortened like the others, with
  `_2` when it is taken. A foreign key to a table outside the scope is a
  comment at the top of its file; sample rows are not written
- `json` writes the `.dbts.json` file of the scope, as `serialize` does;
  a read-only diagram (newer `format_version`) refuses it with
  `unsupported`, since its unknown fields would be lost. Other formats
  export from a read-only diagram
- `dbml` of the whole diagram is its code as the person wrote it
  (`<diagram>.dbml`, `text/plain`, CM-10.1), brought up to date first as for
  `serialize`; a diagram without a code of its own, and a part of one, gets the
  clipboard's DBML
- `markdown_ai` writes the schema for an AI assistant
  (`<diagram>-for-ai.md`, `text/markdown`, EX-10): the diagram's name,
  dialect and description, then the sections Tables, Relationships, Enums,
  Groups and Notes, each left out when it would be empty. Tables, enums
  (by schema, then name), groups and relationships (by their from table
  and columns, then their to table and columns) are sorted by UTF-16 code
  units, so the document's order and the layout never show. Types,
  defaults and SQL stand in code spans, names and comments are escaped. A
  foreign key to a table outside the scope keeps its target with "(not in
  this export)", and a group is listed when it holds a table of the scope,
  chosen itself or not (added 2026-12-23)
- Both cores write `sql`, `json`, `dbml`, `markdown_ai` and `laravel`; the
  other framework formats are Phase 2 (`03-feature-scope.md`) and fail with `unsupported`
  until then. Images (PNG, JPG, WebP, SVG) and the docs PDF are rendered by
the UI, not the core: the UI fetches the scope with `render.get` at the
`full` level and draws it with its own SVG renderer. They are never taken
from the canvas, which only holds what is on screen
(`11-ui-architecture.md`, Image export).

## Tools

| Request | Payload | Result |
| --- | --- | --- |
| `catalog.get` | `{ dialect }` | `{ dialect, types, functions }`: the dialect's type catalog (`06-data-model.md`, Type catalog), each type `{ name, aliases, params: [{ name, required, default }], family, supports, description, is_listed? }` (`is_listed: false` marks a search only type, which the type picker shows only when the typed text matches its name or an alias, so its unfiltered list stays the design preview's; left out means listed; added 2026-12-10, DB-06.2), and the functions a default value may call (lowercase, without parentheses). Needs no document; a dialect without a catalog yet gives empty lists (added 2026-12-01, CO-03) |
| `layout.auto` | `{ scope: "all" or { ids }, label, snap_step? }` | `{ revision }`: Reset all positions (CV-05.2), applied as one undoable change named `label`. Every table and note moves to the design preview's tidy layout by relationships (shared code, `features/canvas-ui/auto-layout.ts`; table heights as in the light index, with the session's view options), each position rounded to `snap_step` (whole units when null or left out); locked tables (TB-14) stay where they are and every line with a bend or a route goes back to its automatic route. The history replays it as its `layout.move` and `layout.route` operations. The TypeScript core lays out scope `"all"` only and refuses `{ ids }` with `unsupported` (updated 2026-12-04) |
| `validate` | | current issues (also pushed as `issues`) |
| `clipboard.copy` | `{ ids }` | `{ json, dbml }`: the UI writes both to the system clipboard (our JSON as a web custom format for exact pasting where the browser supports it, DBML as plain text for text editors and chats; fallback in `11-ui-architecture.md`, Clipboard) |
| `diff` | `{ base: bytes, other: bytes }` | `{ added, changed, removed }`: what differs from the older file `base` to the newer file `other` (version compare, VH-05; settled below) |
| `sql.format` | `{ text, dialect, options? }` | `{ text }`: the SQL laid out anew (SQL formatter, TL-01; settled below). Needs no document |
| `patch.apply` | `{ ops, label, snap_step? }` | as `apply`: a link's operations on a new diagram, with new ids for the link's own (PG-04.3; settled in Editing) |

`sql.format` (settled 2026-12-24, TL-01) changes white space and, where asked,
the case of words, and nothing else:
- `options`, each with a default: `indent` (`"2"`, `"4"`, `"8"`, `"tab"`; two
  spaces), `style` (`standard`, `tabular`), `keyword_case`, `type_case`,
  `function_case` and `identifier_case` (`as_written`, `upper`, `lower`),
  `logical_operators` (`AND` and `OR` `before` or `after` the line break; after),
  `width` (0 to 1000, the longest bracketed expression kept on one line; 50),
  `blank_lines` (0 to 5 between statements; 1), `spaces_around_operators` (true)
  and `semicolon` (`same_line`, `own_line`). An unknown option or value fails
  with `invalid_request`
- A text over the import limit fails with `too_large` before it is read; an
  unclosed string, quoted name or comment with `parse_error`, whose `details`
  are the `line` and `column` it starts at, both from 1
- It is a job in the core that has no parser: `core.wasm` checks the request,
  announces `progress` and gives the host `{ job_id, request_id, text, dialect,
  options }`, `import.wasm` formats it in one call, and the job answers. So it
  runs beside an import, `cancel` stops it, and opening another diagram does too
- `spaces_around_operators` is about operators between two values, PostgreSQL's
  comparisons (`@>`, `&&`, `~*`) too; `::` and its arrows into JSON (`->>`) stay
  as written
- Lines for the client program (`GO`, `DELIMITER`, `\connect`) and the rows of
  `COPY ... FROM stdin` are kept, and a routine or trigger keeps its own line
  breaks and indentation. A word is only told to be a keyword, type or function
  where that is sure; any other is a name
- The TypeScript core has no formatter: `unsupported`

The answer of `diff` (settled 2026-12-24, VH-05.1). Both files are read as
`open` reads them, an older format upgraded; a newer app's file is compared by
the fields this version knows. It needs no open document, and leaves the open
one, its history and its revision as they are. The caller reads versions from
storage and sends their bytes: the core knows no version ids.

- `added` and `removed` list objects as `{ kind, id, table_id?, name }`,
  `changed` as the same plus `changes: [{ field, before, after }]`. Kinds:
  `enum`, `table`, `column`, `index`, `check`, `relationship`, `group`, `note`;
  an id is unique within its kind. `table_id` stands on what is in a table
  (a column's check too), `name` is null where there is none
- `added` and `changed` follow the newer file's order, `removed` the older
  one's: enums, tables, relationships, groups, notes, as the file has them, and
  a table before its columns, indexes and checks, a column before its checks.
  What is in an added or removed table is listed too
- `changes` holds the object's own fields that differ, in alphabetical order,
  with the values as the file writes them; a rename is the field `name`. A
  table is `changed` once when anything in it was added, removed or changed,
  and a column when its checks were; with no field of its own changed,
  `changes` is empty
- `column_order`, a table's last change, holds the ids of the columns both
  files have, in each file's order, when that order differs. The place of any
  other object in its list is no difference; an enum's `values` are a field, so
  their order is
- Layout is no difference: the layout section, and `color` and a note's
  `font_size` in the schema section. Neither are the diagram's name, settings
  and `meta`. A named schema is no kind of its own: a table or enum put in
  another one has a changed `schema_id`, and renaming a schema is not listed

Issue codes (settled 2026-11-30, `06-data-model.md`, Validation): errors
`missing_reference`, `duplicate_table_name` (same schema, names compared
without case; in a dialect without schemas every table counts, updated
2026-12-24, DB-09.7), `duplicate_column_name`, `multiple_primary_keys` (column
flags plus primary indexes above one), `multiple_identity_columns` (SQL Server
diagrams only; object ids: the table and its identity columns; added
2026-12-26, CO-07.4), `relationship_column_count`,
`multiple_cascade_paths` (SQL Server diagrams only: a cascading foreign key
that reaches a table twice or closes a circle, where a delete that sets null
or the default goes on only by `ON UPDATE` keys; object ids: the relationship
and its `from` table; updated 2026-12-24, DB-15.8), `empty_check` (object
ids: the table, the column when the check is on one, and the check) and
`duplicate_check_name` (names compared without case; the table and its checks
of that name; both added 2026-12-24, CO-20.7);
warnings `table_without_primary_key`, `foreign_key_type_mismatch` (the
catalog types differ, an alias counting as its type's name, or the array
dimensions differ; updated 2026-12-11), `relationship_target_not_unique`, `optional_mismatch`,
`index_name_too_long` (MySQL and MariaDB 64, PostgreSQL 63, SQL Server
128), `unknown_type` (a column type that is neither in the dialect's
catalog, by name or alias, nor a named enum; dialects without a catalog are
not checked; added 2026-12-01, CO-03.3), `enum_without_values` (a column
whose enum, named or its own MySQL `enum` or `set` list, has no values;
object ids: the table, the column and a named enum's id; added 2026-12-04,
CO-09.6), and the design preview's three (added 2026-12-12, EX-12.4,
worded as its Issues panel): `id_column_without_relationship` (object ids:
the table and the column; `suggested_link: { table_id, column_id }` names
the primary key column the "Link to" fix links it to, a field no other code
sets), `foreign_key_without_index` (the table and the column) and
`one_to_one_not_unique` (the `from` table, its column and the
relationship), and `check_unknown_column` (a check names a column its
table does not have; object ids as for `empty_check`; added 2026-12-24,
CO-20.6) and `schema_not_exported` (a table outside the default schema in a
dialect without schemas, which exports without it; object ids: the table;
added 2026-12-24, DB-09.7). Every issue's object ids start with or include the table it
belongs to (a relationship issue names its `from` table, the `to` table for
`relationship_target_not_unique`; `optional_mismatch` names no table yet,
since the design preview draws no badge for it), so the Issues panel locates it and the
table shows its badge (added 2026-12-11, EX-12.2). The other catalog rule (attribute
the dialect does not support) joins later. The `apply` result's `issues_changed` says
whether this change altered them.

Clipboard payload (settled 2026-11-30): `clipboard.copy` takes table,
group and note ids (a group brings its members; other kinds are ignored;
an unknown id fails with `not_found`, an empty list with
`invalid_request`). Its `json` is
`{ format: "dbtablesketch-clipboard", format_version: 1, dialect, schema, layout }`
with the `schema` and `layout` sections of `06-data-model.md` holding only
the copy: its tables, groups, notes, the relationships between copied
tables and the enums and schemas they use. `objects.paste` recreates it
with ids the core makes (a redo makes the same ones again), the top left
of the copy at `position`; with `name_copies: true` (the editor's paste and duplicate, owner
2026-12-02, as the design preview names them) every table gets `_copy`, then `_copy_2`, even
when its own name is free; without it (imports) a table whose name is taken gets `_copy`, then
`_copy_2` and so on (SE-03.1, the design preview's names, 2026-12-02); enums and schemas join the ones with the same name or
are added; with `renames_clashes: true` (only `import.apply` sends it) an enum or
group whose name is taken gets `_copy` as tables do; a hand-shaped line's `route`
moves with the tables; a pasted table keeps its group when that group exists here.
`links_to_diagram` (only `import.apply` sends it) lists relationships whose
`from` end has the payload's ids and whose `to` end is a table already in the
diagram; an end that does not exist fails with `not_found`.
Types are pasted as they were copied.

## Code mode (Phase 2)

| Request / event | Payload |
| --- | --- |
| `dbml.get` | returns `{ text, text_revision, diagnostics }`: the diagram's DBML text (the kept `dbml_text`, or while there is none the writer's below the comment that shows the syntax, CM-14), its revision and what to tell about it; `diagnostics` is null when the text could not be read (`dbml.wasm` did not load) |
| `dbml.edit` | `{ changes: [{ from, to, insert }], editor_revision, snap_step? }`: text edits from CodeMirror on the text at `editor_revision` (a `text_revision`); returns `{ revision, text_revision, errors }` once the whole text was read again. New objects go on the `snap_step` grid |
| `dbml.close` | returns `{}`: no editor shows the text any more, so `dbml.edits` stop until the next `dbml.get` |
| `dbml.format` | `{ editor_revision }`: how the text at that `text_revision` is laid out as the writer does (CM-08); returns `{ changes, text_revision }`, changes of white space alone, and changes nothing itself |
| `dbml.locate` | `{ table: id }` or `{ position: { at, editor_revision } }`: where a table stands in the text, or what stands at a place of it (CM-07); returns `{ block, text_revision }`, `block` being `{ from, to, name_from, object }` or null, and `object` the `{ kind, id }` of a table or a relationship, null for another block and for one the diagram does not have |
| event `dbml.edits` | `{ changes, text_revision }`: edits of the text made outside the editor (a change on the canvas, an undo or a redo), one event for each step of `text_revision`; only while an editor shows the text |
| event `dbml.diagnostics` | `{ diagnostics: [{ from, to, severity, message }], text_revision }`, `severity` being `error` or `notice` |
| event `dbml.rewritten` | `{ message, text_revision }`: the whole text was written again: the kept one did not say what the diagram has (CM-03.7), or it could not follow a change by its lines |

Details (settled 2026-12-24, #291):

- `from` and `to` count UTF-16 code units, as CodeMirror does. The changes of
  one list are in text order, do not overlap and are all placed in the text
  before the list, as in a CodeMirror change set. Anything else fails with
  `invalid_request`.
- Another `editor_revision` than the text's fails with `conflict`
  (`details.text_revision`), and nothing is changed. Every `dbml.edits` the
  editor did not know has been sent before that answer, so it has what it needs
  to put it right: move the refused changes behind those edits (CodeMirror's
  `ChangeSet.map`) and send them again with the new `text_revision`. Send one
  edit at a time and keep what is typed meanwhile for the next: an edit sent on
  top of one that is then refused names a revision that is by now that of
  another text, so it would be made in the wrong place. The core reads edits
  that do wait together as one undo step. An edit that changes nothing leaves
  the revision.
- The document keeps the text at once, before it is read, and counts it as a
  change to save (`dirty`). So a failed reading loses nothing: `dbml.edit`
  fails, the text stays, and the next `dbml.get` or `dbml.edit` reads it.
- A text without errors changes the diagram as one undo step ("Edit code"),
  with the ids and places of what is still there. One that reads to the same
  diagram (a comment) makes no step. One with errors leaves the diagram as it
  is; the step that follows once it reads holds everything typed meanwhile.
- Undo and redo change the text with the diagram and leave what was typed
  since without a step. When both changed the same place, the text follows
  the diagram as after a change on the canvas.
- A change of the schema outside the text (`apply`, `import.apply`, undo) is
  answered at once. A kept text follows after the answer: the reader finds the
  smallest edits, `dbml.edits` sends them, and they belong to the undo step of
  the change, so undoing a deleted table brings its comments back. Changes made
  meanwhile come together in the next event, each still in its own step. Layout
  commands send nothing.
- A `settings.update` that changes `code_relationships` moves the
  relationships of the text to the other place in the same way, as edits of its
  own undo step (CM-13.4). One that a column cannot say, one with a comment of
  its own and one written twice stay. While the last reading of the text found
  errors, `apply` with such a change fails with `invalid_op` and changes
  nothing; every other setting, and the same choice again, is taken.
- The comment that shows the syntax is in the text of `dbml.get` alone: exports,
  links and files of a diagram without a `dbml_text` are without it. The first
  `dbml.edit` keeps the text with it, as the person's own.
- What was typed while the text follows is moved behind the edits, so neither
  is lost; where both change the same place, what was typed stays and is read
  as an edit of the diagram after the change. `dbml.edits` raises
  `text_revision`, so an edit the editor sends before it saw that event fails
  with `conflict`: send it again on the new text.
- An editor shows the text from `dbml.get` to `dbml.close`, or to the end of
  the session. Only then the text follows every change at once and
  `dbml.edits` are sent, and `dbml.diagnostics` comes after each change of the
  text. Else changes wait, each for its own undo step, until the next
  `dbml.get` or save, and nothing is read before that.
- A diagram that keeps no text (`dbml_text` null) shows the writer's. After a
  change it is written again and `dbml.edits` has the lines that differ;
  `dbml_text` stays null until the first `dbml.edit`.
- `dbml.locate` waits, as `serialize` does, until the text says what the
  diagram has, since a block is known by its name. It searches a text with
  errors too, for what can still be read of it. A `Ref` of several lines gives
  the line at the place; a `ref` on a column is part of its table's block.
- `serialize`, and `export` of `json`, wait until the text says what the
  diagram has, also for typed text that is still being read, so no file holds a
  text that is behind. When the reader fails they go on at once with the text
  as it is, and when it does not answer the core worker ends the wait after 3 s
  (`SAVE_WAIT_MILLISECONDS`). The text then follows at the next chance, which
  makes the document `dirty` again. `new`, `open` and `close` end the wait too.
- Operations never change the text, and neither do their undo and redo. The one
  that brings a text along is `document.replace` with a file whose `dbml_text`
  is not null: that text takes the place of the kept one, in the undo step of
  the change. A file without one leaves the kept text, which follows.
- When the reader fails, the changes wait for the next change or the next
  `dbml.get`, and the text stays as it is.
- `Project`: its name and `Note` set the diagram's name and description when
  they change in the text; its `database_type` only gives a notice (CM-03.8).
  When they change outside the text (`diagram.update`), the first `Project`
  follows: its name when it has one, and its `Note`, which is added for a new
  description. A text without a `Project` gets none.
- `dbml.format` is a job, so it sends `progress` and can be cancelled. The editor
  makes its `changes` as one step of its own and sends them with `dbml.edit` as
  any other; they are for the text at `text_revision`, so what was typed since
  they were asked for is mapped as usual. `changes` is empty for a text that is
  laid out already. A text with errors is refused with `parse_error` ("Fix the
  errors to format the code."), another revision with `conflict`. Lines stay
  lines but for a block's braces, which get their own; a block the app does not
  read yet keeps the spaces inside its lines, and a front matter all of its text.
- DBML that becomes a new diagram is its text, byte for byte but for a byte order
  mark (CM-09.2): `open` of `dbml`, and `import.apply` of DBML into a diagram
  without objects or a text of its own, in the diagram's dialect. Undoing the
  import leaves an empty text. A text with a mistake (a `Ref` to a table that is
  not there) is kept too and stays as an opened one does. Any other import changes
  the text as a change of the diagram.
- The first `dbml.get` after `open` compares the kept text with the diagram,
  by name and in any order. A text with errors stays as it is.
- `issues` of an edit, and of its undo and redo, comes after the answer and
  before anything of the next request: finding them takes longer on a large
  diagram than the change itself.
- A session that ends fails waiting requests with `cancelled`.

Where the text is read: the core holds the text and the schema; the reader in
`dbml.wasm` keeps only its last reading, in the import worker. The schema of
2,000 tables is 9.3 MB as compact JSON and adds a fifth to half of an edit's time, so it is
sent only when the reader does not have it (at first, after a failure, or to a
new worker). Changes of the diagram go to it as the objects that changed, and it
answers with the edits, or with the objects a typed text changed.
An edit inside one table, or of a comment between blocks, is read alone: the
reader keeps the last good text and where its blocks stand, reads the lines that
differ and gives what a reading of the whole text would. Anything another block
could depend on (a table's name or alias, a linked column, a `ref`, any other
block, a mistake) takes the whole text.
A worker replaced by a crash or an import's time limit costs one such message.

## Persistence

The core produces and accepts bytes; storage lives in the main thread
because file handles need a user gesture there.

```ts
type DiagramSummary = {
  id: string;
  name: string;
  dialect: Dialect;
  tableCount: number;
  savedAt: string; // ISO 8601, when the diagram was last saved
};

interface StorageAdapter {
  list(): Promise<DiagramSummary[]>; // most recently saved first
  load(diagramId: string): Promise<ArrayBuffer>;
  save(diagramId: string, bytes: ArrayBuffer, summary: DiagramSummary): Promise<void>;
  rename(diagramId: string, diagramName: string): Promise<DiagramSummary>;
  remove(diagramId: string): Promise<void>;
}
```

- `rename` changes a saved diagram's name without opening it in the core
  (the diagram list): the summary and the document's `name` change, every
  other field is kept
- Failures reject with a `StorageError` whose `problem` is `full`,
  `blocked`, `not_found` or `failed`
- The port lives in `apps/web/src/lib/storage/storage-adapter.ts`
  (updated 2026-11-30 to match it)

Tagged versions (VH-01 to VH-03) have a port of their own, in
`apps/web/src/lib/storage/version-storage.ts` (2026-12-23):

```ts
type VersionSummary = {
  id: string;
  name: string;
  note: string; // empty without one
  taggedAt: string; // ISO 8601
  revision: number | null; // null in the browser
  author: string | null; // null in the browser, and when the account is gone
};

interface VersionStorage {
  tag(diagramId: string, version: { name: string; note: string }): Promise<VersionSummary>;
  list(diagramId: string): Promise<VersionSummary[]>; // newest first
  load(
    diagramId: string,
    versionId: string,
  ): Promise<{ summary: VersionSummary; bytes: ArrayBuffer }>;
  remove(diagramId: string, versionId: string): Promise<void>;
}
```

- `tag` takes no bytes: the storage copies the diagram it has saved, so a
  version is always a saved document (VH-01.2)
- A diagram that is not saved, an unknown version and a version of another
  diagram are the `not_found` problem; a name or note that breaks its rule
  (`versionProblems`, beside the port) is `failed`; in server mode a diagram
  saved elsewhere since this tab last loaded or saved it is `conflict`
- `BrowserVersions` (static) keeps summaries and documents in two IndexedDB
  stores, and `BrowserStorage.remove` deletes them with their diagram;
  `ServerVersions` (server) uses `/api/diagrams/{diagram_id}/versions`
- `AppStorage.versions()` loads the build's adapter on its first call and
  keeps it; the adapters are not part of the first load

Sharing (SH-01, D21, server mode only) has these requests:

| Request | Who | Answer |
| --- | --- | --- |
| `PUT /api/diagrams/{diagram_id}/visibility` with `{"visibility":"public"}` or `"private"` | owner | 200 `{ visibility, share_id }`; 422 `invalid_visibility` |
| `POST /api/diagrams/{diagram_id}/share-link`, no body | owner | 200 `{ visibility, share_id }` with a new share id; 409 `diagram_private` |
| `PUT /api/diagrams/{diagram_id}/share-image?revision=<n>` with an `image/png` body of at most 5 MiB | owner | 204; 409 `diagram_private`; 415 `unsupported_media_type`; 413 `body_too_large`; 422 `invalid_fields`; 409 `share_image_outdated` with the stored image's `revision` |
| `GET /api/shared/{share_id}` | anyone, no session | 200 `{ revision, updated_at, document }` with an `ETag`; 304 to a matching `If-None-Match`; 404 `not_found` |
| `GET /api/shared/{share_id}/image.png` | anyone, no session | 200 the PNG with an `ETag`; 304; 404 `not_found`, also without an image |
| `GET /api/shared/{share_id}/versions` | anyone, no session | 200 a list of `{ version_id, name, created_at }`, newest first; 404 `not_found` |
| `GET /api/shared/{share_id}/versions/{version_id}` | anyone, no session | 200 `{ version_id, name, created_at, document }` with an `ETag`; 304; 404 `not_found`, also for a missing version |

- `GET /api/diagrams/{diagram_id}` has an `ETag` (the revision, with the share id
  while it is public) and answers 304 to a matching `If-None-Match`: the owner's
  docs ask with it for a newer save (DC-01.4)
- `GET /api/diagrams/{diagram_id}` and each entry of `GET /api/diagrams` also
  have `visibility` and `share_id` (null while private)
- A save (`PUT /api/diagrams/{diagram_id}`) answers `{ revision, updated_at,
  visibility, share_id }`, so a tab that was open while the diagram was made
  public or private elsewhere follows at its next save: the badge, the Share
  menu and the share image (SH-04.2)
- Making a public diagram public again keeps its share id; making it private
  drops it. Neither request changes `revision` or `updated_at`
- Every share id that opens nothing (unknown, malformed, old, of a deleted
  diagram) answers the same 404, byte for byte
- Making the diagram private, New link and deleting the diagram delete the
  share image, so the editor uploads it again after New link
- After a save, going public and New link the editor reads the saved document
  again, draws it in a core session of its own and uploads it with that
  revision, so unsaved changes are never in the image. One image is made at a
  time, and a newer save makes one that is not sent yet unnecessary. A failure
  says nothing; the next save sends another (SH-04.5)
- The request log writes `***` in place of a share id
- The shared view reads `GET /api/shared/{share_id}` when it opens, then every
  30 seconds while it is visible with `If-None-Match` (SH-03.6). It sends
  `HEAD /api/diagrams/{diagram_id}` once to know whether to show Open in
  editor: 200 for the owner, 401 or 404 for anybody else (SH-01.6)
- The shared view reads the version list each time History is opened, and a
  version for its page `/s/{share_id}/versions/{version_id}` or for Compare
  with current, which reads the diagram again as the current side (VH-06).
  A missing version and a diagram that is not shared say the same
- The embed reads and checks the same way and sends nothing else (SH-03.5).
  It keeps nothing in the browser: `app.html` gives it a local storage in
  the page's memory, since a frame of another site may be refused the real one
- `/s/` and `/embed/` pages open without a session and answer the same for
  every share id. `/embed/` pages send `Content-Security-Policy:
  frame-ancestors *`; every other path outside `/api/` sends
  `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`. `/s/`,
  `/embed/` and `/api/shared/` send `X-Robots-Tag: noindex`

Snapshot links on a server (PG-05, PG-07, D22) have these requests, neither with
a session:

| Request | Answer |
| --- | --- |
| `POST /api/snapshots` with the document as its body | 201 `{ snapshot_id }`; checked in this order: 403 `playground_closed`; 429 `too_many_snapshots` with `Retry-After`; 413 `diagram_too_large`; 422 `invalid_document` or `format_too_new`; 422 `table_cap` |
| `GET /api/snapshots/{snapshot_id}` | 200 `{ created_at, document }`; 410 `snapshot_expired`; 404 `not_found`, the same for an unknown and a malformed id |

- The document is answered as it was sent, but for a byte order mark and white
  space around it. No other method changes a snapshot (405)
- Only a snapshot that is made counts for the 30 an hour of a client address.
  The count is in memory; the address is never stored or logged, and the
  request log writes `***` in place of a snapshot id
- A snapshot expires 30 days after it was made, and a year after its last
  opening. The date is always stored and counts only while the instance setting
  `snapshot_expiry` (off by default) is on. An expired snapshot's document is
  deleted when somebody opens any expired snapshot or makes a new one; its id
  stays and answers 410, also after the setting is turned off
- A closed playground makes no snapshots but still opens the ones made before
- `/snapshot/{snapshot_id}` pages open without a session and answer the same for
  every id. They and `/api/snapshots/` send `X-Robots-Tag: noindex`,
  `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`

| Implementation | Mode | Notes |
| --- | --- | --- |
| `BrowserStorage` | static | IndexedDB; Save writes here |
| `FileStorage` | static | Save to file: File System Access API where supported, download elsewhere; writes a linked diagram's file on Save (PG-09.5 to PG-09.8) |
| `ServerStorage` | server | REST API (SV-06); while `dirty`, autosave about a second after editing stops and at least every `autosave_seconds` (DM-03) |
| Cloud providers | static, server | Phase 5, after the stable release (D19): one adapter per provider in a registry (PG-12 Google Drive, PG-13 OneDrive and SharePoint, PG-14 Dropbox, PG-15 GitHub), each linked like a file |

Save flow: UI calls `serialize`, passes the bytes to the adapter, then marks
the revision saved (`dirty` clears).

Linked files (PG-09.5 to PG-09.8, Chrome and Edge): browser storage keeps
each linked diagram's `FileSystemFileHandle` (handles can be stored in
IndexedDB) and the file's `lastModified` from the last read or write. Save
writes browser storage first, then the linked file; a refused permission
or a missing file leaves the browser copy saved and reports that the file
was not written. A `lastModified` newer than the stored one means the file
changed on disk, and the editor asks before writing (PG-09.7). The link is
not part of the `.dbts.json` file or the core's document. Save requests
the write permission (`createWritable`) on the click, before `serialize`,
since the prompt needs the click's user activation (PG-09.9). Autosave
(PG-17) uses the same path after editing stops and never prompts.

## Live editing (Phase 3)

Decision: D26 in `04-decisions.md`. Criteria: RT-01 to RT-07.
A plan until it is built: names may still change in the building tasks, the
rules may not without a new decision.

The core has no socket. `LiveConnection` (main thread, an adapter beside
`StorageAdapter`) carries messages between the core worker and
`GET /api/diagrams/{diagram_id}/live`.

| Core request / event | Payload |
| --- | --- |
| `live.start` | `{ revision, access }`: the open document is the server's at that revision. From here `apply`, `undo`, `redo`, `import.apply` and code changes also make `live.send` |
| `live.receive` | `{ message }`: a `batch` or `refused` from the server. Takes the waiting batches back, runs it, runs them again, and sends one `changed` for all of it |
| `live.stop` | keeps the document and the waiting batches, for Save as a copy and for coming back |
| event `live.send` | `{ message }`: a batch for the server |
| event `live.waiting` | `{ count }`: batches the server has not confirmed; the save status shows it |

Messages on the socket are JSON texts with a `type`.

| From the editor | Fields |
| --- | --- |
| `join` | `revision` (what `GET` answered or the last one received), `app_version` |
| `batch` | `batch_id` (UUIDv7), `base_revision` (the last revision received), `created_ids`, and either `operations` or `code_changes` (as `dbml.edit`'s `changes`, placed in the text of `base_revision` with this person's own waiting changes) |
| `presence` | `cursor` (`{ x, y }` on the canvas, or null), `selection` (ids), `code_selection` (`{ from, to }` or null), `view` (the visible rectangle) |

| From the server | Fields |
| --- | --- |
| `joined` | `revision`, `access`, `connection_id`, `people`; the missing batches follow |
| `reload_needed` | the batches after the editor's revision are gone (24 hours), or the revision is unknown |
| `batch` | `revision`, `batch_id`, `connection_id`, `user_id`, `operations` or `schema_change`, `code_changes`, `created_ids`, `updated_at`, `replaced` (`[{ user_id, id, field }]`, values of others set at the same moment); the sender gets it too, as the confirmation |
| `refused` | `batch_id`, `code`, `message`, `details` (with `user_id` when somebody else's change is the reason) |
| `access` | `access`, the new level |
| `people` | who is here: `connection_id`, `user_id`, `name`, `is_guest`, `color` |
| `presence` | the latest of every connection that changed, in one message |
| `discussion` | something in a discussion changed (below) |
| `discussion_read` | `thread_id`, `last_read_number`: only to the same person's other tabs |

- **Undo** is a batch with one operation, `changes.revert { changes, mode }`.
  A change is `{ id, field, before, after }`, an object that came or went
  `{ id, before, after }` with the whole object or null. With `mode` `fields`
  each field goes back where its value still is `after`, and the others stay;
  with `whole` one that is not fails the batch with `conflict`. An object
  goes away only as the step left it, else `conflict`. Redo is the same with
  `before` and `after` exchanged. When nothing is left to take back the batch
  fails with `conflict` too, and the step is passed over
- **`created_ids`** are taken in order. When running a batch needs others (a
  dialect change that met a new column), the server's list in `batch` counts,
  and the sender runs its batch again with it. New objects of typed code take
  the sender's id for the object of that name
- **The same batch twice** (`batch_id` is known) is answered with the `batch`
  message of the first time and changes nothing
- **Code**: the server moves `code_changes` behind the changes after
  `base_revision`, reads the text and derives the schema change. A text that
  then has errors is `refused` with `code_conflict`. A `batch` of operations
  carries the text edits the server made of it, so an editor without the code
  open never loads `dbml.wasm` for it
- **Refused** codes: those of the core, `forbidden` (the level), `code_conflict`
  and `diagram_too_large`
- **Close codes**: 1001 the server stops, 1009 too large, 4401 no session,
  4404 no diagram or no access to it, 4408 too slow to receive. After 1001,
  4408 and a lost network the editor connects again
- The server sends a ping every 20 seconds and drops a connection that has not
  answered two
- `operations` are the operations of `apply`, except that a list position past
  the end is the end
- The TypeScript core answers `unsupported`, and the static build has neither
  the adapter nor the requests in its first load

### Discussions on the connection

Decision: D27. Criteria: RT-03. The core knows nothing of discussions: the
editor writes them over REST, and the main thread reads these messages
without passing them to the worker.

- `discussion` has `discussion_count`, `kind` (`thread_started`,
  `message_added`, `message_changed`, `message_deleted`, `status_changed`,
  `anchor_changed`, `thread_deleted`), `thread_id`, `user_id` (who did it) and
  the `thread` or `message` as the REST answer has it. It is sent after the
  transaction, to everybody connected, the sender too
- `joined` carries `discussion_count` as well. When a number is not the next
  one, the editor reads the summary and the open thread again
- Nothing about discussions is a `batch`: it raises no `revision` and is not
  among the batches kept for 24 hours

## Temporary TypeScript core

- Runs in a Web Worker too, so timing and async behavior match the real core
- Implements the whole protocol shape; capabilities start with editing,
  history, viewport, search, JSON open and save, and grow as the UI needs
- Built small and plain; it is replaced, not maintained long term
- From CR-04 (Phase 1b, decided 2026-12-12) it leaves the app build: the app
  runs only the WASM core, and the TypeScript core stays in the repository
  as a test reference, run only by the conformance suite and the fixture
  comparisons of CR-03 and CR-04.4. It gets no new features; a comparison
  covers only what it already has
- Lives in `apps/web/src/lib/core/ts-core/`, started by `startCoreWorker()`
  (`lib/core/core-worker.ts`); the UI imports only `#lib/core` (`CoreClient`,
  `startCoreWorker`), and a lint rule forbids the rest (CR-02.3)
- `CoreClient.request(type, payload)` is typed per request and returns a
  promise of its result or rejects with `CoreRequestError` (`code`,
  `details`); `on(event, listener)` delivers events. State classes wrap
  these in runes
- Operations and requests are registries (one handler each, grouped by
  area). Every operation changes the document through a change recorder
  that keeps the steps to take it back: a failed batch rolls back with
  them, undo runs them, and redo replays the batch's operations

## Conformance tests

- One Vitest suite in `packages/core-protocol` drives a core only through
  messages: create, apply, undo, redo, viewport, import, export
- Each check names the capabilities it needs and is skipped when the core
  does not report them, so a core can start small; the TypeScript core must
  skip none (`apps/web/src/lib/core/core-worker.test.ts` runs the suite in
  a real Web Worker). Each check also lists the requests, operations and
  error codes it proves, so coverage of Phase 1 (CR-05.1) is computed, not
  claimed
- Every operation has a check that applies it, compares the result, undoes
  it (the document must match exactly, `meta` aside) and redoes it
- It runs against the TypeScript core now and the Rust WASM core later; the
  swap is allowed only when both pass the same suite
- Tests name acceptance criterion IDs where they prove one

## Settled questions (2026-11-29)

- TypeScript types from Rust: `ts-rs`, generated files committed and checked
  in CI
- Light index: sent in full when a diagram opens, then patched through
  `changed` events (about 40 bytes per object plus its name, so roughly
  400 KB more at 5,000 tables with names)
- Clipboard: our JSON plus DBML text
- Viewport: owned by the UI (browser storage or a per-user server setting),
  not part of the document; `viewport.set` only tells the core what is on
  screen
- From the UI architecture review (2026-11-29): the index carries names;
  `viewport.set` takes `detail` from the UI and returns stubs for
  off-screen relationship ends; `changed` carries `ids` of every touched
  object and `counts`; `render.get` serves image export without culling
