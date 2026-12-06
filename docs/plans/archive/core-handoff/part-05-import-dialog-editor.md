# Part 5: Import dialog on the editor

## Goal

On the real editor, File > Import and Mod+I open the shared import dialog from part 4, driven by the core through `CoreSession`: paste text or upload a file (IM-01.1), the detected format and dialect shown and overridable (IM-02.1), counts and every warning and skipped statement with its line before applying (IM-04.1). Name clashes, applying and dropped files come in part 6.

## Read first

- `README.md`, and Handoff from part 4 (the component's props, the owner's approval).
- `docs/plans/acceptance/03-import-export.md` lines 10 to 36.
- `apps/web/src/lib/commands/editor-commands.ts` lines 110 to 165 (file commands).
- `apps/web/src/lib/state/core-session.svelte.ts` lines 100 to 140.

## Known facts

- The real editor registers no `file.import` command (`editor-commands.ts:122` to `:165` has open, save, saveToFile, makeCopy, settings, close), checked 2026-12-06.
- Named tests for IM-02.1, IM-03.1 and IM-04.1 exist in the core (`ts-core/import/import.test.ts`); the criteria need the dialog's tests too.

## Code

- Approach: the real editor already has everything the dialog needs. `CoreSession` has `parseImport`, `discardImport` and `applyImport` (`state/core-session.svelte.ts:171` to `:212`), `LayoutState` has `isImportDialogOpen`, `openImport()` and `closeImport()` (`state/layout-state.svelte.ts:89`, `:150` to `:156`), and the menu bar already lists `file.import` (`features/shell/menu-bar.svelte:44`), so it shows as soon as the command is registered. Part 5 adds an `ImportSource` over the editor's own session, the `file.import` command and the dialog in `diagram-editor.svelte`. `apply` is one call to `session.applyImport`, so it goes in now (the dialog's Import button would otherwise fail); part 6 adds the IM-03.1 tests on both sides and the dropped file. Cancelling a running parse when the dialog closes is already done by `ImportFlow.close()` (it bumps the read number, so a late reading is discarded, `import-flow.svelte.ts:91` to `:98`, `:113` to `:115`); nothing new is needed for it, only the `onOpenChange` wiring below.
- Files:
  - `apps/web/src/lib/features/import-export/editor-import-source.ts` (new): `createEditorImportSource(session: CoreSession): ImportSource`.
  - `apps/web/src/lib/features/import-export/editor-import-source.test.ts` (new).
  - `apps/web/src/lib/commands/editor-commands.ts`: a `file.import` command between `file.open` (`:122` to `:127`) and `file.save`.
  - `apps/web/src/lib/features/shell/diagram-editor.svelte`: the flow next to `diagramCommands` (after `:233`), the `<ImportDialog>` after `<ShortcutsSheet>` (`:831` to `:834`).
  - `apps/web/tests/e2e/import-dialog.spec.ts` (new).
  - `CHANGELOG.md`: one line under `## [Unreleased]`, `### Added`.
- Names: `createEditorImportSource`; in `diagram-editor.svelte` the const `importFlow`; unit tests `parse reads through the editor's session`, `discard forgets the reading`, `apply applies the reading with the name clash choice`; e2e titles below.
- Pattern to copy: `features/design-preview/preview-import-source.ts` (the port, without the second session), and the preview's wiring in `preview-editor.svelte:96` and `:632` to `:641`. Unit test style: `features/canvas-ui/import-dialog/import-flow.svelte.test.ts` (a fake source) and the existing `CoreSession` tests with a real ts-core client (`grep -rln "new CoreSession" apps/web/src/lib --include='*.test.ts'` for one to copy the setup from).

```ts
// editor-import-source.ts
// The real editor's import source (IM-01 to IM-04, D12 of the core-handoff plan): the editor's
// own core session reads the input against the open diagram, keeps the reading until it is
// applied or discarded, and applies it as one undo step (IM-03.3).
import type { ImportSource } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

export function createEditorImportSource(session: CoreSession): ImportSource {
  return {
    parse: (bytes, format, dialect) => session.parseImport(bytes, format, dialect),
    discard: (importId) => session.discardImport(importId),
    apply: async (importId, onConflict) => {
      await session.applyImport(importId, onConflict);
    },
  };
}

// editor-commands.ts, after file.open
{
  id: "file.import",
  label: labels.import,
  shortcut: "Mod+I",
  // As on the preview: Mod+I opens it while a field has focus too (not in a menu or dialog).
  worksWhileTyping: true,
  isAvailable: isEditable,
  run: () => layout.openImport(),
},

// diagram-editor.svelte, script
import ImportDialog from "#lib/features/canvas-ui/import-dialog/import-dialog.svelte";
import { ImportFlow } from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";
import { createEditorImportSource } from "#lib/features/import-export/editor-import-source.ts";
/** File > Import (IM-01): read and applied by the editor's own core session. */
const importFlow = new ImportFlow(createEditorImportSource(session));

// diagram-editor.svelte, markup, after <ShortcutsSheet>
<ImportDialog
  flow={importFlow}
  isOpen={layout.isImportDialogOpen}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      void importFlow.close();
      layout.closeImport();
    }
  }}
/>
```

If the read-only check (`isAvailable: isEditable`) hides the menu item where the preview shows it, keep it: the preview has no read-only state, and a read-only diagram must not change.

E2e, `apps/web/tests/e2e/import-dialog.spec.ts`: `for (const side of sides)` with `openSample(page, side)` from `canvas-behavior-pages.ts` (the online shop on both pages, PostgreSQL); copy `importDialog`, `readPastedSql`, `newTablesSql` and the steps from `import-design-preview.spec.ts:58` to `:171` (keep that file as it is). Each test stands alone. Titles, each prefixed with `${side}: `:
- `IM-01.1 File > Import opens the import dialog with paste text and upload a file`: the File menu's Import item shows Ctrl+I or ⌘I, opens the dialog, Paste text checked and focused, Upload a file not checked, Read and Import disabled; Escape closes it; Mod+I opens it again; Cancel closes it.
- `IM-01.1 an uploaded file is read`: Upload a file, Choose file with `gift-cards.sql` (`newTablesSql`), the file name and `2 tables, 4 columns, 1 relationship, 0 indexes` shown.
- `IM-02.1 the detected format and dialect are shown and can be changed`: paste `newTablesSql`, Read; Format `sql`, SQL dialect `postgresql`; choosing `mysql` reads again (the log gets `The input is MySQL and the diagram is PostgreSQL`, 2 entries); choosing Format `dbtablesketch` shows `[data-import-problem]`, hides the dialect select and disables Import.
- `IM-04.1 counts and every skipped statement with its line show before Import`: paste `newTablesSql`, Read; counts `2 tables, 4 columns, 1 relationship, 0 indexes`; the log has 1 entry with `Line 9` and `Skipped: CREATE VIEW unused_gift_cards AS SELECT * FROM gift_cards`; Escape; no `gift_cards` table on the canvas and the status bar's table count is unchanged (`tableCount(page)`).

CHANGELOG line: `- File > Import (Ctrl/Cmd+I) reads pasted SQL or diagram files, or an uploaded file, into the open diagram: it shows the detected format and SQL dialect (both can be changed), what will be imported and every warning and skipped statement with its line.`

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add `file.import` with Mod+I to the real editor's commands and render the shared dialog in the real editor as the Code section says.
3. Add `createEditorImportSource` over the editor's `CoreSession` (its import methods exist) and close the flow when the dialog closes, as the Code section says.
4. Write `apps/web/tests/e2e/import-dialog.spec.ts`: for both sides, IM-01.1, IM-02.1 and IM-04.1 with the same steps.
5. Unit tests; `bun run check`; CHANGELOG line (import SQL or a diagram file into the open diagram).
6. Commit (`feat:[#121] ...`) with Status and Handoff, push, wait for CI.

## Done when

- IM-01.1, IM-02.1 and IM-04.1 tests pass on both sides in CI; every other check passes.

## Review before ending

- The dialog on both pages shows the same text, counts and focus order for the same input.
- Tick this part in README Status and rewrite README Handoff.
