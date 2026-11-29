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
   undo, redo, autosave, validation and (later) real-time all see every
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
phase the TypeScript types there are the source of truth; when the Rust core
arrives, its types generate TypeScript with `ts-rs` (decided 2026-11-29),
written as committed `.ts` files into `packages/core-protocol`, and
CI checks the two match.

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
| `open` | `{ bytes, format? }` (our JSON, SQL, DBML, Rails; detected when omitted) | `{ document_id, warnings, read_only }` (`read_only` for a file from a newer `format_version`, CR-06.3) |
| `close` | | |
| `serialize` | `{ format: "dbtablesketch" }` | `{ bytes }` (pretty JSON, stable key order) |
| `stats` | | `{ wasm_memory_bytes, tables, columns, relationships, revision }` (for the memory panel, D12) |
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
(`import:dbml`); feature flags such as `code_mode` are added as they come. A
known request or operation the core does not support fails with
`unsupported`; an unknown one with `invalid_request` (request) or
`invalid_op` (operation).

Session details (settled 2026-11-30, while building the TypeScript core):
- `new` and `open` start at revision 0 with empty history and `dirty`
  false, and announce `history` and `dirty`
- `serialize` marks the current revision as saved, so `dirty` clears (there
  is no separate "mark saved" request); saving the same document twice gives
  the same bytes
- Requests that need a document (everything except `hello`, `new`, `open`,
  `close` and `cancel`) fail with `no_document` when none is open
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
  `changed` event, the same way every other change does
- The core sends `changed`, `history` and `dirty` before the response, so
  the UI holds the change when the request's promise resolves
- An empty `ops` list fails with `invalid_request`. A failing operation
  rolls the whole batch back and its error carries `details.op_index`
  (settled 2026-11-30)
- Defaults for new objects (settled 2026-11-30): columns are not null,
  not keys, no default, no comment; tables have no schema, color, group or
  comment; relationships have no name, both ends required, no actions; a
  new table without `position` is placed at 0, 0 with the default width

### Operations

| Group | Operations |
| --- | --- |
| Diagram | `diagram.update` (name, description), `settings.update`, `dialect.change` (converts types, returns a report) |
| Schemas, enums | `schema.add`, `schema.update`, `schema.delete`; `enum.add`, `enum.update`, `enum.delete` |
| Tables | `table.add`, `table.update` (name, comment, color, alias, schema), `table.delete` (removes its relationships), `table.duplicate` |
| Columns | `column.add`, `column.update`, `column.delete` (removes its index parts and relationships), `column.move` (reorder) |
| Indexes, checks | `index.add`, `index.update`, `index.delete`, `index.move`; `check.add`, `check.update`, `check.delete` |
| Relationships | `relationship.add`, `relationship.update` (kind, optional sides, on delete / update, name, color), `relationship.swap`, `relationship.delete` |
| Groups | `group.add` (with member ids), `group.update`, `group.delete` (`keep_members` or `delete_members`), `group.set_members` |
| Notes | `note.add`, `note.update`, `note.delete` |
| Records | `records.set` (whole table), `records.update_cells` |
| Layout | `layout.move` (many ids with x, y), `layout.resize`, `layout.collapse` |
| Bulk | `objects.delete` (mixed ids), `objects.recolor`, `objects.paste` (clipboard payload at a position) |

Update operations carry only the fields that change:
`{ "op": "column.update", "id": "c-new", "set": { "nullable": true } }`.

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
| `index.get` | | Light index of every object: `{ id, kind, name, x, y, w, h, group_id }` (for culling, minimap, fit to view, lasso, select all, keyboard order, the tables panel and its search). `name` is the table or group name; for notes, the first line of text, cut to 40 characters |
| `viewport.set` | `{ rect, zoom, detail }` | Render data at `detail` for objects in `rect`, every relationship touching them, and stubs for off-screen relationship ends (see below); the core then keeps pushing updates for objects in `rect` |
| `object.get` | `{ id }` | Full detail of one object (side panel, inspector) |
| `render.get` | `{ scope: "all" or { ids }, detail }` | Render data for the scope with no subscription and no culling (image and SVG export, docs PDF); reports `progress` for large scopes |
| `search` | `{ query, limit }` | Fuzzy matches over tables and columns with ids (command palette, search) |

`rect` is chosen by the UI and already includes its margin around the
view. `detail` is chosen by the UI too (`11-ui-architecture.md` owns the
zoom cut-offs), so both cores render exactly the level they are asked for.

Render data depends on the level of detail (D11), three levels:
- `full` (above about 50% zoom): columns with name, type, key, nullable and
  comment flags, indexes and relationship anchor points
- `keys` (about 25% to 50%): name, color and only the primary and foreign
  key columns, with their anchors
- `compact` (below about 25%): `{ id, name, color, w, h, column_count,
  relationship_count }`

At every level, table render data includes `collapsed`, `column_count` and
`relationship_count` (for accessible names), and each relationship end says
which column it uses. The UI attaches an end to that column's handle when
the column is drawn, otherwise to the table's own handle.

Stubs: a relationship touching an object in `rect` is sent even when its
other table is outside, and that other table comes with it as `compact`
render data marked `stub: true`. The canvas needs both ends of a line to
draw it. A stub is replaced by normal render data once its table enters
`rect`.

## Events (core to UI)

| Event | Payload | Used for |
| --- | --- | --- |
| `changed` | `{ revision, ids: [every object the change touched, visible or not], upserted: [render data of changed objects in the view rectangle], index: [index entries that changed], removed: [ids], schema_changed: bool, counts?: { tables, columns, relationships } }` (`counts` when `schema_changed`) | redraw, minimap, side panel refresh (by `ids`), status bar counts |
| `history` | `{ can_undo, can_redo, undo_label, redo_label }` | Edit menu, shortcuts |
| `issues` | `{ errors: [...], warnings: [...] }` with object ids (debounced) | issue list, badges on tables |
| `dirty` | `{ dirty, since_revision }` | Save button state, autosave, leave-page warning |
| `progress` | `{ job_id, label, done, total }` | import, auto layout, export of big diagrams |
| `log` | `{ level, message }` | debug panel (development builds) |

Events are batched: the core sends at most one `changed` per animation frame
worth of work.

## Import

| Request | Payload | Result |
| --- | --- | --- |
| `import.parse` | `{ bytes, format?, dialect? }` | `{ import_id, format, stats: { tables, columns, relationships, indexes, groups, notes }, warnings, skipped, conflicts: [table names that exist] }` (nothing changed yet) |
| `import.apply` | `{ import_id, on_conflict: "keep_both" or "override", position? }` | `{ revision, created_ids }` (one undo step, IM-03) |
| `import.discard` | `{ import_id }` | |

Large imports report `progress` and can be cancelled.

## Export

| Request | Payload | Result |
| --- | --- | --- |
| `export` | `{ format, scope: "all" or { ids }, options }` | `{ filename, mime, bytes }` or a zip for multi-file formats |

Formats from the core: `sql` (per dialect, optional `INSERT`s for records),
`laravel`, `laravel_blueprint`, `adonis`, `json` (our format), `dbml`,
`markdown_ai`. Images (PNG, JPG, WebP, SVG) and the docs PDF are rendered by
the UI, not the core: the UI fetches the scope with `render.get` at the
`full` level and draws it with its own SVG renderer. They are never taken
from the canvas, which only holds what is on screen
(`11-ui-architecture.md`, Image export).

## Tools

| Request | Payload | Result |
| --- | --- | --- |
| `layout.auto` | `{ scope: "all" or { ids } }` | applied as one undoable change |
| `validate` | | current issues (also pushed as `issues`) |
| `clipboard.copy` | `{ ids }` | `{ json, dbml }`: the UI writes both to the system clipboard (our JSON as a web custom format for exact pasting where the browser supports it, DBML as plain text for text editors and chats; fallback in `11-ui-architecture.md`, Clipboard) |
| `diff` | `{ base: bytes, other: bytes }` or version ids | `{ added, changed, removed }` per object (version compare, VH-05) |

## Code mode (Phase 2)

| Request / event | Payload |
| --- | --- |
| `dbml.get` | returns the current DBML text |
| `dbml.edit` | `{ changes: [{ from, to, insert }], editor_revision }`: text edits from CodeMirror; the core re-parses and applies the schema change as one change |
| event `dbml.edits` | `{ changes, revision }`: minimal text edits caused by canvas changes, applied to the editor |
| event `dbml.diagnostics` | `{ errors: [{ from, to, message }] }` |

## Persistence

The core produces and accepts bytes; storage lives in the main thread
because file handles need a user gesture there.

```ts
interface StorageAdapter {
  list(): Promise<DiagramSummary[]>;
  load(diagramId: string): Promise<ArrayBuffer>;
  save(diagramId: string, bytes: ArrayBuffer, summary: DiagramSummary): Promise<void>;
  remove(diagramId: string): Promise<void>;
  listVersions(diagramId: string): Promise<VersionSummary[]>;
  saveVersion(diagramId: string, name: string, note: string, bytes: ArrayBuffer): Promise<VersionSummary>;
  loadVersion(diagramId: string, versionId: string): Promise<ArrayBuffer>;
}
```

| Implementation | Mode | Notes |
| --- | --- | --- |
| `BrowserStorage` | static | IndexedDB; Save writes here |
| `FileStorage` | static | Save to file: File System Access API where supported, download elsewhere |
| `ServerStorage` | server | REST API, autosave every `autosave_seconds` while `dirty` |

Save flow: UI calls `serialize`, passes the bytes to the adapter, then marks
the revision saved (`dirty` clears).

## Temporary TypeScript core

- Runs in a Web Worker too, so timing and async behavior match the real core
- Implements the whole protocol shape; capabilities start with editing,
  history, viewport, search, JSON open and save, and grow as the UI needs
- Built small and plain; it is replaced, not maintained long term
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
