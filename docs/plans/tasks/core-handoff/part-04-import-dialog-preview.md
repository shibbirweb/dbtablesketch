# Part 4: Import dialog on the preview

## Goal

The import dialog, built once in `apps/web/src/lib/features/canvas-ui/import-dialog/` with its flow state behind a small port, opens from the preview's File > Import and Mod+I on `/d/online-shop`: paste text or upload a file, the detected format and SQL dialect with an override, counts, warnings and skipped statements with line numbers, and the name clash choice (Keep both or Override). The preview reads the input with a real core (D12). Import on the preview comes in part 4b, the real editor in parts 5 and 6; the plan pauses after part 4b for the owner (D12).

## Read first

- `README.md` (D3, D12).
- `docs/plans/acceptance/03-import-export.md` lines 10 to 36 (IM-01 to IM-04).
- `apps/web/src/lib/features/design-preview/export-dialog.svelte` lines 1 to 60 and 190 to 300, and its footer (search `Dialog.Footer`).
- `apps/web/src/lib/state/core-session.svelte.ts` lines 110 to 135.
- `apps/web/tests/design-parity/preview-fixtures.ts` (the converter to move).

## Known facts

- The preview lists File > Import with Mod+I but it does nothing (`preview-editor.svelte:127`, no `run`); Mod+E is handled in `handleShortcut` at `:407`; `<ExportDialog>` renders at `:615`. Checked 2026-12-06 on `b9f4f8e` plus part 3 (`2a90e18`).
- Part 3 lifted a `startSecondSession` function into `preview-editor.svelte` (a `CoreSession(startCoreWorker())` started with the app version), used for Make a copy and drops.
- `import.parse` takes `{ bytes, format?, dialect? }` and returns `{ import_id, format, dialect, stats: { tables, columns, relationships, indexes, groups, notes }, warnings: [{ line, message }], skipped: [{ line, statement }], conflicts: string[] }`; `import.apply` takes `{ import_id, on_conflict: "keep_both" | "override", position? }`; `import.discard` takes `{ import_id }` (`packages/core-protocol/src/requests.ts:147` to `:175`).
- The parity fixtures convert a preview sample (`SampleDiagramData`, `design-preview/sample-schema.ts:154`) into a `Diagram` in `buildPreviewFixture` (`tests/design-parity/preview-fixtures.ts:190`); `writeDiagramFile(diagram)` from `@dbtablesketch/file-format` gives the file text.
- `EditorPreviewState` extends `LayoutState` (`editor-preview-state.svelte.ts:25`), which holds `isExportDialogOpen` and `openExport` (`state/layout-state.svelte.ts:87`, `:136` to `:145`); the online shop sample has a table `orders` (`sample-schema.ts:223`).

## Code

- Approach (D12): the dialog renders props and talks to one `ImportFlow` state class; the flow reaches a core through the port `ImportSource`, so the preview (here) and the real editor (part 5) only supply a source. The preview's source reads the input in a short-lived core session opened on the preview's current diagram (so name clashes are real), with the converter the parity fixtures already have, moved from `tests/` into `src/`.
- Files:
  - `apps/web/src/lib/features/canvas-ui/import-dialog/import-source.ts` (new): types `ImportSource`, `ImportReading` (`RequestResult<"import.parse">`), `ImportConflictChoice` (`"keep_both" | "override"`).
  - `canvas-ui/import-dialog/import-flow.svelte.ts` (new): class `ImportFlow`.
  - `canvas-ui/import-dialog/import-flow.svelte.test.ts` (new): unit tests with a fake `ImportSource`.
  - `canvas-ui/import-dialog/import-dialog.svelte` (new): props `{ flow: ImportFlow; isOpen: boolean; onOpenChange: (isOpen: boolean) => void }`.
  - `apps/web/src/lib/state/core-session.svelte.ts`: methods `parseImport(bytes, format?, dialect?)`, `discardImport(importId)`, `applyImport(importId, onConflict)`, each a `this.#client.request(...)` like `open` at `:118` (send `bytes.slice(0)`).
  - `apps/web/src/lib/state/layout-state.svelte.ts`: `isImportDialogOpen = $state(false)`, `openImport()`, `closeImport()` next to the export ones.
  - `apps/web/src/lib/features/design-preview/preview-document.ts` (new): `documentFromSample(sample: SampleDiagramData, identity: { id: string; name: string }): Diagram`, the body of `buildPreviewFixture` with the helpers it uses (`fixtureGroupId`, `paletteHex`, `fontSizes` and the column and index converters above it). `buildPreviewFixture` then calls it with the fixture's id and name, and `tests/design-parity/preview-fixtures.ts` re-exports what other tests import from it. `preview-fixtures.test.ts` must still pass, so the fixture files do not change.
  - `apps/web/src/lib/features/design-preview/preview-import-source.ts` (new): `createPreviewImportSource(diagram: PreviewDiagram, startSession: () => Promise<CoreSession>): ImportSource`.
  - `apps/web/src/lib/features/design-preview/preview-editor.svelte`: `file.import` gets `run: () => editor.openImport()`; `handleShortcut` gets Mod+I next to Mod+E (same guard, `preventDefault`); render `<ImportDialog>` next to `<ExportDialog>` with one `ImportFlow` made from `createPreviewImportSource(diagram, startSecondSession)`; `onOpenChange(false)` calls `flow.close()` then `editor.closeImport()`.
  - `apps/web/src/lib/i18n/en.ts`: an `importDialog` block after `exportDialog`.
  - `apps/web/tests/e2e/import-design-preview.spec.ts` (new).

```ts
// import-source.ts
export type ImportSource = {
  parse: (bytes: ArrayBuffer, format?: InputFormat, dialect?: Dialect) => Promise<ImportReading>;
  discard: (importId: string) => Promise<void>;
  /** Applies a reading; part 4b implements it on the preview, part 5 on the real editor. */
  apply: (importId: string, onConflict: ImportConflictChoice) => Promise<void>;
};

// import-flow.svelte.ts
export class ImportFlow {
  sourceKind = $state<"paste" | "upload">("paste");
  pastedText = $state("");
  fileName = $state<string | null>(null);
  isReading = $state(false);
  reading = $state.raw<ImportReading | null>(null);
  /** A parse_error or too_large message from the core, shown instead of a reading. */
  problem = $state<string | null>(null);
  conflictChoice = $state<ImportConflictChoice>("keep_both");
  canImport = $derived(this.reading !== null && !this.isReading && objectCount(this.reading.stats) > 0);
  #bytes: ArrayBuffer | null = null;
  constructor(readonly source: ImportSource) {}

  readPastedText()            // #bytes = TextEncoder bytes of pastedText; #read()
  async readFile(file: File)  // fileName = file.name; #bytes = await file.arrayBuffer(); #read()
  chooseFormat(format)        // #read(format, this.reading?.dialect)
  chooseDialect(dialect)      // #read(this.reading?.format, dialect)
  async apply()               // await source.apply(reading.import_id, conflictChoice); #reset()
  async close()               // discard the current reading if any; #reset()
  async #read(format?, dialect?) {
    // discard the previous reading first; isReading is true while waiting; send #bytes.slice(0);
    // a CoreRequestError sets `problem` to its message and leaves `reading` null
  }
}
function objectCount(stats) // tables + groups + notes
```

- `createPreviewImportSource`: `parse` starts a session, opens the bytes of `writeDiagramFile(documentFromSample({ dialect, tables, relationships, groups, notes, enums }, { id: "design-preview", name: "Design preview" }))` built from the diagram's current state, then calls `parseImport`; it keeps that session per reading (`Map<string, CoreSession>` by `import_id`), and `discard` discards the reading and closes its session. `apply` throws `new Error("Import on the design preview comes in part 4b")` for now.
- The dialog, in the export dialog's style (`Dialog.Content` classes, `sectionHeading`, the radio cards, the footer), with `data-import-dialog`:
  1. Header: title "Import", description "Paste SQL or a diagram file, or upload one. Nothing changes until you choose Import."
  2. Section "1. Source": two radio cards, "Paste text" and "Upload a file". Paste: a `textarea` (monospace, 8 rows, label "SQL or diagram file", placeholder "CREATE TABLE ...") and a "Read" button (disabled while empty or reading). Upload: an outline "Choose file" button that opens a hidden `input type=file` (accept `.sql,.json`), then the file name; choosing a file reads it.
  3. Section "2. Format" (once there is a reading or a problem): two `select`s labelled "Format" (Diagram file, SQL) and "SQL dialect" (MySQL, PostgreSQL; only for SQL), set to the reading's values; a change reads again.
  4. Section "3. What will be imported": one line of counts ("4 tables, 23 columns, 3 relationships, 5 indexes", plus groups and notes when not 0), then a list (`max-h-48 overflow-y-auto`, `data-import-log`) of every warning and skipped statement: a "Line 12" badge (none when the line is null), then the message, or "Skipped: " and the statement on one truncated line with the whole statement in `title`. A problem shows here instead, in `text-destructive`.
  5. Section "4. Name clashes" (only with `conflicts`): "These tables already exist: orders, customers" and two radio cards, "Keep both" (detail "Imported tables get a new name") and "Override existing" (detail "Existing tables are replaced").
  6. Footer: "Cancel" (outline, closes) and "Import" (disabled unless `flow.canImport`).
  Escape and Cancel close and discard. Focus starts on the first radio card.
- Messages (`importDialog`): `title`, `description`, `sourceStep: "1. Source"`, `formatStep: "2. Format"`, `contentsStep: "3. What will be imported"`, `conflictsStep: "4. Name clashes"`, `paste: "Paste text"`, `upload: "Upload a file"`, `pasteLabel`, `pastePlaceholder`, `read: "Read"`, `reading: "Reading..."`, `chooseFile: "Choose file"`, `format: "Format"`, `formats: { dbtablesketch: "Diagram file", sql: "SQL" }`, `dialect: "SQL dialect"`, `counts(stats)`, `line(line: number)`, `skipped: "Skipped: "`, `existingTables(names: string[])`, `keepBoth`, `keepBothDetail`, `override`, `overrideDetail`, `cancel: "Cancel"`, `import: "Import"`.
- Test titles: unit `IM-02.1 a new format or dialect reads the input again and discards the old reading`, `IM-04.1 a reading's counts, warnings and skipped statements are kept for the dialog`, `closing discards the reading`, `a parse error shows its message and no reading`; e2e (preview only; parts 5 and 6 reuse the steps on both pages) `File > Import and Mod+I open the import dialog`, `pasted SQL shows its format, dialect, counts and log`, `a changed dialect reads the pasted SQL again`, `an uploaded file is read`, `a table named like an existing one shows the name clash choice`, `axe finds no accessibility violations in the import dialog in light and dark`.
- Pattern to copy: `export-dialog.svelte` (look), `canvas-ui/command-palette.svelte:18` to `:29` (a shared component that renders props), `tests/e2e/export-design-preview.spec.ts:17` to `:50` and `:140` (menu, keyboard and axe steps).

## Steps

1. `git pull` on `feat/core-handoff`.
2. The `CoreSession` import methods, the layout state flag, `import-source.ts` and `import-flow.svelte.ts` with its unit tests; run `cd apps/web && bunx --bun vitest run src/lib/features/canvas-ui src/lib/state`.
3. Move the converter into `preview-document.ts` and point `buildPreviewFixture` at it; run `bunx --bun vitest run tests/design-parity` (the fixture files must not change).
4. `import-dialog.svelte`, the `importDialog` messages, `preview-import-source.ts` and the preview wiring (menu, Mod+I, dialog).
5. `import-design-preview.spec.ts` with the tests named in Code; `bun run check`.
6. Commit (`feat:[#121] the import dialog on the design preview: paste or upload, format, counts, log and name clashes`) with Status and Handoff, push, wait for CI.

## Done when

- The dialog works on `/d/online-shop` as the Goal lists, its e2e tests pass in CI, and every other check passes.
- Handoff lists the dialog's states and how to reach each on `/d/online-shop`, for the owner's review after part 4b.

## Review before ending

- Handoff names the `ImportFlow` and `ImportSource` API as built, for parts 4b and 5.
- Tick this part in README Status and rewrite README Handoff.
