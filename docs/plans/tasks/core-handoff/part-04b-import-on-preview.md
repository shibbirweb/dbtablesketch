# Part 4b: Import on the preview

## Goal

Import in the preview's import dialog adds what was read to the preview's diagram: Keep both renames clashing tables, Override replaces them, the imported objects are placed as one block next to the existing tables and the whole import is one undo step ("Import"). Then the plan pauses for the owner to approve the dialog's look and flow on `/d/online-shop` (D12).

## Read first

- `README.md` (D12), and Handoff from part 4 (the `ImportFlow` and `ImportSource` API).
- `apps/web/src/lib/features/design-preview/preview-import-source.ts` and `preview-document.ts` (from part 4).
- The `PreviewDiagram` methods the Code section names.

## Known facts

- `import.apply` on the core does Keep both or Override, places the imported tables next to the existing ones (IM-05.6) and returns `{ revision, created_ids }` (`packages/core-protocol/src/requests.ts:167` to `:174`); IM-03.2 and IM-03.3 are ticked for the core (#359).
- Part 4's API is in the README Handoff (`ImportFlow`, `ImportSource`, `createPreviewImportSource`, one session per reading kept by `import_id`).
- Override deletes the clashing tables by id and pastes the imported ones under new ids, as one history step named "Import" (`ts-core/requests/import-requests.ts:137` to `:165`).
- `PreviewDiagram` keeps its own `SampleTable`s, relationships, groups, notes and enums (`design-preview/preview-diagram.svelte.ts:86` to `:92`); undo steps are whole snapshots taken by `change(label, applyChange)` (`:215`, `recordStep` at `:210`); `deleteTables` drops a table's lines too (`:567` to `:584`); `ColumnKeyType` is `"primary" | "unique" | "index" | "none"` (`sample-schema.ts:40`). Checked 2026-12-06 on `80cb4b9`.

## Code

- Approach: the preview's source keeps the session it read with (part 4). `apply` runs `applyImport` there, reads the whole document back (`serialize`), and works out the change against the preview: the tables Override deleted are the preview table ids missing from the document (the session was opened with the preview's own ids); the imported objects are those whose ids are in `created_ids`. A reverse converter turns them into preview objects, and one new `PreviewDiagram` method makes the change as one undo step named "Import".
- Files:
  - `apps/web/src/lib/features/design-preview/preview-objects.ts` (new): `previewObjectsFromDocument(document: Diagram, objectIds: readonly string[]): ImportedPreviewObjects`, the reverse of `preview-document.ts` for tables, relationships, enums, groups and notes.
  - `apps/web/src/lib/features/design-preview/preview-objects.test.ts` (new).
  - `apps/web/src/lib/features/design-preview/preview-diagram.svelte.ts`: method `applyImport(imported: ImportedPreviewObjects, removedTableIds: string[])` after `deleteTables` (`:567`).
  - `apps/web/src/lib/features/design-preview/preview-import-source.ts`: `apply` replaces the part 4 placeholder.
  - `apps/web/src/lib/features/canvas-ui/import-dialog/import-dialog.svelte`: after a successful `flow.apply()`, a `toast.success(messages.importDialog.imported(tableCount))` where the flow's last reading had `stats.tables` (keep the reading's count before `apply` starts over).
  - `apps/web/src/lib/i18n/en.ts` `importDialog`: `imported: (tableCount: number) => "Imported 1 table" / "Imported N tables"`.
  - `apps/web/tests/e2e/import-design-preview.spec.ts`: the four tests below.
- Names: type `ImportedPreviewObjects = { tables: SampleTable[]; relationships: SampleRelationship[]; enums: SampleEnum[]; groups: SampleGroup[]; notes: SampleNote[] }`; helpers in `preview-objects.ts`: `previewTable(table, layout)`, `previewColumn(column, table)`, `typeText(type)`, `defaultText(value)`, `keyTypeOf(column, table)`, `previewIndexes(table)`, `previewRelationship(relationship)`, `tableColorName(hex)`, `groupColorName(hex)`, `noteFontSize(size)`; tests `IM-05.1 imported tables come back as preview tables with their columns, keys, defaults, comments and indexes`, `relationships, enums, groups and notes come back as preview objects`, `IM-03.1 Import on the preview adds the pasted tables`, `IM-03.1 Keep both renames a clashing table and Override replaces it`, `IM-03.3 one Undo removes the whole import`, `an imported enum column keeps its values` (preview e2e titles).
- Pattern to copy: invert `preview-document.ts:39` to `:166` (`paletteHex`, `columnType`, `columnDefault`, `fixtureColumn`, `fixtureIndexes`, `fixtureTable`) and its relationship, group and note mapping in `documentFromSample`; `PreviewDiagram.deleteTables` (`preview-diagram.svelte.ts:567`) and `change(label, applyChange)` (`:215`) for one undo step.

```ts
// preview-import-source.ts, apply
async apply(importId, onConflict) {
  const session = sessions.get(importId);  // throw if missing
  const result = await session.applyImport(importId, onConflict);
  const document = readDocument(await session.serialize({ markSaved: false }));  // readDiagramFile, throw on a problem
  const keptTableIds = new Set(document.tables.map((table) => table.id));
  const removedTableIds = diagram.tables.map((table) => table.id).filter((tableId) => !keptTableIds.has(tableId));
  diagram.applyImport(previewObjectsFromDocument(document, result.created_ids), removedTableIds);
  sessions.delete(importId);
  session.close();
}
// CoreSession.applyImport must return the core's { revision, created_ids }; change its return type if part 4 made it void.

// preview-diagram.svelte.ts
/** Import (IM-03): drops the tables Override replaced, with their lines, and adds what was read, as one undo step. */
applyImport(imported: ImportedPreviewObjects, removedTableIds: string[]) {
  this.change("Import", () => {
    this.tables = [...this.tables.filter((table) => !removedTableIds.includes(table.id)), ...imported.tables];
    this.relationships = [
      ...this.relationships.filter((line) => !removedTableIds.includes(line.fromTableId) && !removedTableIds.includes(line.toTableId)),
      ...imported.relationships,
    ];
    this.enums = [...this.enums, ...imported.enums];
    this.groups = [...this.groups, ...imported.groups];
    this.notes = [...this.notes, ...imported.notes];
  });
}

// preview-objects.ts, the rules
// tables: ids in objectIds; x, y, width, collapsed, locked from document.layout.tables[id]
// color: tableColorName(hex) = tableColors entry with that hex, else "blue" (the preview's addTable default, preview-diagram.svelte.ts:254)
// column type text: name, then "(" params joined with ", " ")" when params exist, then "[]" per array_dims;
//   { enum_id } gives enumId (PostgreSQL named enum) and the enum's name as the type; values give enumValues
// keyTypeOf: primary_key or a part of the table's primary index -> "primary"; unique -> "unique";
//   the only column of a non-unique one-column index -> "index"; else "none"
// previewIndexes: every unique or index of two or more column parts -> { id, columnIds, isUnique }
//   (one-column indexes are the "index" key type; expression parts are left out)
// defaultText: string -> `'${value}'`, number -> String(value), expression -> value; null -> undefined
// isUnsigned, isAutoIncrement (auto_increment or identity), comment ("" -> undefined)
// relationships: ids in objectIds; the first column of from and to; kind, optional ends, on delete and on update as stored
// enums: ids in objectIds -> { id, name, values: values.map((value) => value.name) }
// groups and notes: ids in objectIds; colors and font sizes through the inverse of paletteHex and fontSizes
```

The e2e tests paste on `/d/online-shop` (File > Import, "Paste text", Read, Import):
- `CREATE TABLE gift_cards (id serial PRIMARY KEY, code varchar(20) NOT NULL UNIQUE, balance numeric(10,2) DEFAULT 0);` gives a `gift_cards` table on the canvas and in the Tables list with its three columns, and the toast "Imported 1 table".
- `CREATE TABLE orders (id bigint PRIMARY KEY);` with Keep both gives a second `orders` table with the core's new name (read it from the Tables list; there are then two tables whose names start with `orders`); with Override the old `orders` table and its lines are gone and the new one has only `id`.
- After an import of two tables, one Mod+Z removes both and the canvas is as before.
- `CREATE TYPE gift_card_state AS ENUM ('active', 'spent'); CREATE TABLE gift_cards (id serial PRIMARY KEY, state gift_card_state);` gives a `state` column whose type shows `gift_card_state` with the enum's values in the inspector.

## Steps

1. `git pull` on `feat/core-handoff`.
2. `preview-objects.ts` with its unit tests, as in Code; run `cd apps/web && bunx --bun vitest run src/lib/features/design-preview`.
3. `PreviewDiagram.applyImport`, the preview source's `apply`, the dialog's toast and the `imported` message.
4. The four e2e tests in `import-design-preview.spec.ts`, as in Code.
5. `bun run check`; commit (`feat:[#121] Import on the design preview adds the tables, one undo step`) with Status and Handoff, push, wait for CI.

## Done when

- The new e2e tests pass in CI, with every other check.
- Handoff, Open questions asks the owner to approve the import dialog's look and flow on `/d/online-shop`, with the steps to see each state, and the end line is `Part 4b done: ...`.

## Review before ending

- Imported tables keep their columns, keys, nullability, comments, enums, indexes and relationships on the preview.
- Tick this part in README Status and rewrite README Handoff.
