# Part 6: Import clashes and drop

## Goal

The import dialog lists tables whose names clash with existing ones and offers Keep both (imported tables renamed) or Override existing, then Import applies everything as one undo step (IM-03.1); a file dropped on the open editor opens the dialog with the file loaded (IM-01.2). On both pages.

## Read first

- `README.md` (D15), and Handoff from part 5.
- `docs/plans/acceptance/03-import-export.md` lines 10 to 31.
- `apps/web/src/lib/features/diagrams/file-drop-target.svelte`.

## Known facts

- `import.apply` goes through `objects.paste` with Keep both or Override, is one undo step and is refused while read-only (HISTORY.md, Core handoff); IM-03.2 and IM-03.3 are ticked (#359).
- `file-drop-target.svelte` handles drops on the list page (PG-09.1), checked 2026-12-06.

## Code

- Approach: the clash list and the Keep both or Override choice are already in the shared dialog (`import-dialog.svelte:277` to `:300`) and apply works on both pages (parts 4b and 5), so the clash part is tests on both sides. The new code is the drop (D15): both editors' `FileDropTarget` (`diagram-editor.svelte:702`, `preview-editor.svelte:572`) stop opening the dropped file and hand it to the import dialog instead, with the source set to Upload a file and the file read at once. The diagram list (`routes/+page.svelte:239`) keeps opening it. The overlay says "Drop the file to import it" on the editors.
- Files:
  - `apps/web/src/lib/features/canvas-ui/import-dialog/import-flow.svelte.ts`: `readFile(file)` becomes a wrapper around a new `readFileBytes(fileName: string, bytes: ArrayBuffer)`, which sets `sourceKind = "upload"`, `fileName`, the bytes, and reads.
  - `apps/web/src/lib/features/canvas-ui/import-dialog/import-flow.svelte.test.ts`: one test for `readFileBytes`.
  - `apps/web/src/lib/features/diagrams/file-drop-target.svelte`: optional prop `dropMessage: string`, default `messages.fileOpening.dropToOpen`, shown in the overlay (`:64`).
  - `apps/web/src/lib/features/shell/diagram-editor.svelte`: `openDroppedFile` (`:592` to `:599`) replaced by `importDroppedFile`; the `<FileDropTarget>` gets `onFile={importDroppedFile}` and `dropMessage={messages.importDialog.dropToImport}`. Remove imports that become unused (`openFileInEditor` and whatever only it used; check with `bun run check`).
  - `apps/web/src/lib/features/design-preview/preview-editor.svelte`: the same for `openDroppedFile` (`:324` to `:330`) and `:572`, with `editor` in place of `layout`. This is the preview change the owner approved (D15).
  - `apps/web/src/lib/i18n/en.ts` `importDialog`: `dropToImport: "Drop the file to import it"`, `readOnlyDiagram: "This diagram is read-only, so nothing can be imported into it."`.
  - `apps/web/tests/e2e/import-dialog.spec.ts`: the tests below, inside the existing `for (const side of sides)`.
  - `apps/web/tests/e2e/open-and-save.spec.ts` and any other spec that drops a file on an open editor and expects it to open: change it to drop on the list page, or to expect the import dialog. Find them with `grep -n "dropFile" apps/web/tests/e2e/*.ts` (the list page drops at `open-and-save.spec.ts:79`, `:115`, `:122` stay as they are if they drop on `/`).
- Names: `readFileBytes`, `importDroppedFile`, prop `dropMessage`, messages `dropToImport` and `readOnlyDiagram`; unit test `readFileBytes reads a dropped file as an upload`; e2e titles below.
- Pattern to copy: the e2e `dropFile` helper (`tests/e2e/open-and-save.spec.ts:26` to `:40`; copy it into `import-dialog.spec.ts`, or move it to `tests/e2e/diagram-files.ts` and import it in both); the IM-03.1 and IM-03.3 steps from `import-design-preview.spec.ts:189` to `:255`, reading tables from the Tables list (`tablesPanel`) and the status bar count (`tableCount` from `canvas-behavior-pages.ts`) rather than canvas cards, since the real canvas draws only what is in view.

```ts
// import-flow.svelte.ts
/** Reads an uploaded file, detecting its format and dialect. */
async readFile(file: File): Promise<void> {
  await this.readFileBytes(file.name, await file.arrayBuffer());
}

/** Reads a file's bytes as an upload: a file dropped on the editor (IM-01.2). */
async readFileBytes(fileName: string, bytes: ArrayBuffer): Promise<void> {
  this.sourceKind = "upload";
  this.fileName = fileName;
  this.#bytes = bytes;
  await this.#read();
}

// diagram-editor.svelte
/** A file dropped on the open editor goes to the import dialog, read at once (IM-01.2, D15). */
function importDroppedFile(file: OpenedFile | null) {
  if (!file || layout.isPresenting) {
    return;
  }
  if (!isEditable()) {
    toast.error(messages.importDialog.readOnlyDiagram);
    return;
  }
  layout.openImport();
  void importFlow.readFileBytes(file.name, file.bytes);
}

// preview-editor.svelte: the same with `editor.isPresenting`, `editor.openImport()` and no read-only branch
```

E2e, added to `import-dialog.spec.ts` (each prefixed `${side}: `, each test stands alone):
- `IM-03.1 Keep both imports a clashing table under a new name`: read `ordersSql` (`CREATE TABLE orders (id bigint PRIMARY KEY);`); the dialog's `[data-import-conflicts]` names `orders`, Keep both checked; Import; the toast `Imported 1 table`; the Tables list has two rows starting with `orders`; the status bar count is one more.
- `IM-03.1 Override replaces the existing table`: the same SQL, choose Override, Import; the Tables list has one `orders` row; the status bar count is unchanged; on the preview the `orders` card has 1 column row (`[data-column-row]`); on the real editor open `orders` from the Tables list and check the same.
- `IM-03.3 one Undo removes the whole import`: import `newTablesSql` (2 tables); count + 2; Mod+Z; count as before and no `gift_cards` row in the Tables list.
- `IM-01.2 a file dropped on the editor opens the import dialog with the file loaded`: `dropFile(page, { name: "gift-cards.sql", text: newTablesSql })`; the dialog is visible, Upload a file checked, `[data-import-file-name]` is `gift-cards.sql`, counts `2 tables, 4 columns, 1 relationship, 0 indexes`; nothing is added until Import (count unchanged).

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add the clash list and choice, and apply, as the Code section says.
3. A file dropped on the open editor (both pages) opens the dialog with that file loaded; a drop on the list page still opens it as a diagram (D15). Update the e2e tests that expected a drop on the editor to open the file.
4. Add IM-03.1 and IM-01.2 tests to `apps/web/tests/e2e/import-dialog.spec.ts` for both sides (Keep both renames, Override replaces, one Undo removes the whole import, a dropped `.sql` loads the dialog).
5. Unit tests; `bun run check`.
6. Commit (`feat:[#123] ...`) with Status and Handoff, push, wait for CI.

## Done when

- IM-03.1 and IM-01.2 tests pass on both sides in CI; every other check passes.

## Review before ending

- A drop on a read-only diagram is refused with a message, not a silent failure; File > Import is hidden there (part 5).
- Tick this part in README Status and rewrite README Handoff.
