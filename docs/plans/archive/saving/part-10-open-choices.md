# Part 10: Open choices

## Goal

On the real editor, File > Open offers This device... (Mod+O) and Browser... with part 2's saved diagrams dialog (D7); with unsaved changes, opening asks This window (Save, Don't save or Cancel first) or New window; a file dropped with Shift held opens in a new tab (PG-09.10). The preview's behavior tests run on both pages.

## Read first

- `README.md` (D7) and Handoff from part 9.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 42.
- `apps/web/src/lib/features/diagrams/open-file-command.ts` and `opened-files.ts`.
- The files part 2's Handoff names.

## Known facts

- An opened file reaches a new editor page through `OpenedFileHandOff` (`features/diagrams/opened-files.ts`), which lives in this page's memory, so a new tab cannot take it; a file for a new window must travel another way (for example a short-lived IndexedDB record or a `BroadcastChannel`). Checked 2026-12-06 on `acba9b1`.
- A drop on an open diagram goes to the import dialog (core-handoff D15); Shift+drop is the new tab exception.

- Parts 2 and 9 (`64ac00e`): the preview's open flow is `whenSaved(openHere, openInNewWindow)` with `pendingOpen`, `saveAndOpen`, `discardAndOpen`, `openInNewWindow` (`preview-editor.svelte:262` to `:289`), `openFromDevice` (`:292`, a file in a new window only toasts), `openFromBrowser` (`:303`, lists `storage.diagrams.list()` with `linkedFileName: null`) and `openSavedDiagram` (`:311`, `goto` or `window.open(path, "_blank")`); `file.open` (label `openFromDevice`, Mod+O) and `file.openFromBrowser` are registered there; the menu bar shows the Open submenu only when `file.openFromBrowser` is registered. The real editor registers `file.open` as a plain item (`commands/editor-commands.ts:136`); `saving-file-menu-preview.spec.ts` has a test "keeps a plain Open item and has Autosave" for it.
- `openFileInEditor(file, { handOff, currentDiagramId, openHere, startSession })` checks the file, reads an SQL file into a new diagram, then `handOff.put(diagramId, file)` and `goto` (`features/diagrams/open-file-command.ts:29` to `:61`). The editor takes a handed-off file in `onMount` (`diagram-editor.svelte:539` to `:551`). The leave guard is `beforeNavigate` with `isLeaveConfirmed` and `leave()` / `saveAndLeave()` (`:607` to `:640`); `FileDropTarget` calls `onFile(file)` from `handleDrop(event)` (`file-drop-target.svelte`), with no access to the Shift key today; the editor sends drops to the import dialog (`importDroppedFile`, `:643`), the list opens them (`routes/+page.svelte:335`).
- `DiagramListState.linkedFilePaths` (part 6) maps diagram ids to `LinkedFile`s from `FileLinks.list()`.

## Code

- Approach: the real editor gets the preview's open flow; a file for a new window travels by a `BroadcastChannel` (the new tab asks for it by a one-time id in its address, and the first tab answers with the `OpenedFile`, handle included, since file handles survive structured cloning in Chromium). `openFileInEditor` gains a `where` choice. Shift on a drop opens the file in a new tab from the editor and the list alike.
- Files:
  - `apps/web/src/lib/features/diagrams/file-transfer.ts` (new):
    ```ts
    // A file opened for a new window (PG-09.10): the new tab asks for it on a BroadcastChannel by a
    // one-time id in its address, and this tab answers. The page memory hand-off cannot cross tabs.
    const channelName = "dbtablesketch-file-transfer";
    export const transferSearchParameter = "transfer";
    type TransferMessage = { kind: "request"; transferId: string } | { kind: "file"; transferId: string; file: OpenedFile };
    /** Keeps the file for one request (or 60 s) and opens the diagram's address with the id in a new tab. */
    export function openFileInNewWindow(diagramId: string, file: OpenedFile, openWindow: (url: string) => void = (url) => window.open(url, "_blank")): void
    // transferId = crypto.randomUUID(); channel answers a matching request with { kind: "file", ... }, then closes;
    // setTimeout 60_000 closes it too; url = `${resolve("/d/[id]", { id: diagramId })}?${transferSearchParameter}=${transferId}`
    /** Asks the tab that opened this one for its file; null when nobody answers within the wait. */
    export function receiveTransferredFile(transferId: string, waitMilliseconds = 5000): Promise<OpenedFile | null>
    ```
  - `features/diagrams/open-file-command.ts`: `OpenFileOptions.where?: "here" | "new_window"` (default "here"); with `"new_window"` the SQL branch and the diagram branch call `openFileInNewWindow(diagramId, file)` instead of `handOff.put` and `goto` (never `openHere`).
  - `features/diagrams/file-drop-target.svelte`: `onFile(file, options: { isShiftHeld: boolean })` from `event.shiftKey` in `handleDrop`; both callers updated.
  - `features/shell/diagram-editor.svelte`:
    - `onMount`: `const transferId = page.url.searchParams.get(transferSearchParameter)` (`$app/state`); when set, `file = await receiveTransferredFile(transferId)` before the session opens, then `replaceState` the address without the parameter (`$app/navigation`); a null answer falls back to `openSaved(diagramId)` (a reload of such a tab finds the browser copy or the draft).
    - The preview's flow: `pendingOpen`, `whenSaved(openHere, openInNewWindow)` (unsaved means `controller.hasUnsavedChanges`), `saveAndOpen` (`await diagramCommands.save()`, then open only when `!controller.hasUnsavedChanges`), `discardAndOpen`, `openInNewWindow`; opening here sets `isLeaveConfirmed = true` first so the leave guard does not ask again.
    - `openFromDevice()`: `whenSaved(() => void diagramCommands.open(), () => void diagramCommands.open({ where: "new_window" }))`. The picker must open in a click: without unsaved changes that is the menu click, otherwise the question's button.
    - `openFromBrowser()`: lists `storage.diagrams.list()` with `linkedFileName` from `storage.fileLinks.list()` (`linkedFilePath` of `{ folderName: link.folderHandle?.name ?? null, fileName }`), opens `SavedDiagramsDialog`; `openSavedDiagram(id)` as on the preview.
    - `importDroppedFile(file, { isShiftHeld })`: with Shift, `openFileInEditor(file, { ..., where: "new_window" })` instead of the import dialog.
    - Render `SavedDiagramsDialog` and `OpenWithUnsavedChangesDialog` as the preview does.
  - `diagram-commands.ts` / `create-diagram-commands.ts`: `open(options?: { where?: "here" | "new_window" })` passing `where` to `openFileInEditor`.
  - `commands/editor-commands.ts`: `file.open` gets `label: labels.openFromDevice` and runs a new dependency `openFromDevice`; register `file.openFromBrowser` (`labels.openFromBrowser`, `run: openFromBrowser`); the editor's own Mod+O goes through `file.open` as today.
  - `routes/+page.svelte`: `openFile(file, { isShiftHeld })` opens in a new window with Shift.
  - `apps/web/tests/e2e/saving-file-menu-preview.spec.ts`: the real editor test "keeps a plain Open item" changes to expect the Open submenu.
  - `apps/web/tests/e2e/saving-open-choices.spec.ts` (new). A new tab is `const newPage = await context.waitForEvent("page")` around the click.
- Test titles: unit `PG-09.10 a file sent to a new window reaches the tab that asks for it once`, `PG-09.10 nobody answering gives null after the wait` (two `BroadcastChannel`s in one test process; Node has `BroadcastChannel`); e2e both pages (`sides`) `PG-09.10 File > Open offers This device and Browser`, `PG-09.10 Browser lists the diagrams saved in this browser and opens one`, `PG-09.10 with unsaved changes opening asks this window or a new window`; e2e real editor `PG-09.10 New window opens the chosen diagram in a new tab and leaves this one as it is`, `PG-09.10 a file opened in a new window arrives there with its link` (`useDeviceFiles`), `PG-09.10 Save and open saves first, Don't save opens without saving`, `PG-09.10 a file dropped with Shift held opens in a new tab` (dispatch a `drop` event with `shiftKey: true` and a `DataTransfer` built in the page, as `dropFile` style helpers in `tests/e2e/diagram-files.ts` do).
- Pattern to copy: the preview's flow (`preview-editor.svelte:262` to `:317`), `leave()` (`diagram-editor.svelte:623`), `saving-file-menu-preview.spec.ts` (menu and question steps), `tests/e2e/diagram-files.ts` (a dropped file).

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. `saving-open-choices.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#248] Open from this device or the browser, in this window or a new one`) with Status and Handoff, push, wait for CI.

## Done when

- PG-09.10 has passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
