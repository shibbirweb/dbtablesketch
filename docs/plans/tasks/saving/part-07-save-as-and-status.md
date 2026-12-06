# Part 7: Save as and the save status

## Goal

On the real editor, File > Save as (Mod+Shift+S) replaces Save to file and opens part 1's dialog (PG-11.1): This device asks for a folder and writes the named file in it, asking to Replace an existing one, then links it and shows the folder and file in the top bar (D9, part 3b), Browser saves to browser storage, Download keeps it in the browser and downloads (D4). The place used last is selected next time and saving moves the diagram's save place (PG-11.2). The top bar's status says unsaved or saved and where, and a click saves, or opens Save as for a diagram never saved (PG-11.3). The behavior tests from part 1 run on both pages.

## Read first

- `README.md` and Handoff from part 6.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 44 to 52.
- `apps/web/src/lib/features/shell/diagram-editor.svelte` lines 225 to 260 and 505 to 530.
- The files parts 1, 5 and 6's Handoff names.

## Known facts

- Many e2e tests read the status text exactly (`toHaveText("saved now")` in `canvas.spec.ts`, `tables.spec.ts`, `columns.spec.ts`) and choose File > Save to file (`canvas.spec.ts`, `tables.spec.ts`, `columns.spec.ts`, `relationships.spec.ts`, `indexes.spec.ts`); they change with the new text and menu. Checked 2026-12-06 on `acba9b1`.

- Parts 5 and 6 (`a0bcbcf`): the controller has `link`, `linkedFile`, `#keepLink(link)`, `save({ isOverwriteAllowed })` returning `{ ok: true, fileProblem }`, `{ ok: false, reason: "read_only" | "storage" | "file_changed" }`, `fileChangedQuestion`, `saveToFile()` (picker, moves the link), `unlinkFile()`. `DiagramCommands` has `save`, `saveToFile`, `overwriteChangedFile`, `openFileVersion`, `cancelFileChanged`, `unlinkFile`, `isLinked`, `linkedFilePath`; `create-diagram-commands.ts` reports results through `reportSaveResult`, and its toasts' action is "Save to file" running `saveToFile()`. The real editor's status text is built at `diagram-editor.svelte:513` to `:523` and the top bar gets no `onSaveStatusClick`.
- Parts 1 and 3b (preview): `PreviewSaving.save()` opens Save as when `place` is null (`preview-saving.svelte.ts:154`), and Mod+S runs the same (`file.save`), so Mod+S on a never saved diagram opens Save as (the preview wins over PG-08.1's older wording). `saveAsFromPreview` toasts only on `"saved"` and the Replace question finishes with `replaceFile()` (`preview-editor.svelte:183` to `:201`); `<SaveAsDialog>` at `:916` gets `places` and `lastPlace`.
- `SavingPreferences` (`features/diagrams/saving-preferences.svelte.ts:59`) holds `newDiagramPlace`, `isFirstVisitQuestionOn`, `isAutosaveOn`, written by `update(changes)`; it has no last save place yet. `DiagramSummary` is `{ id, name, dialect, tableCount, savedAt }` (`storage/storage-adapter.ts:10`). `withoutFileSystemAccess` removes `showOpenFilePicker` and `showSaveFilePicker` (`tests/e2e/diagram-files.ts:34`); `useDeviceFiles` in `tests/e2e/device-files.ts` fakes the pickers over the origin private file system (`showDirectoryPicker` answers the folder named in `sessionStorage` `e2e.folder`, default "Projects").
- Tests that choose File > Save to file and read the download (`tables.spec.ts:29` to `:39`, `canvas.spec.ts:329`, `:348` and three more, `columns.spec.ts:46`, `relationships.spec.ts:46`, `indexes.spec.ts:35`), and `open-and-save.spec.ts`, `unsaved-changes-and-tabs.spec.ts:288`, `saving-linked-files.spec.ts`, `saving-save-as-preview.spec.ts` name it too.

## Code

- Approach: the controller learns the diagram's save place (linked file, browser, or browser plus a download, D4) and a `saveAs(choice)` that sets it, as `PreviewSaving` does; the editor renders part 1's `SaveAsDialog` and part 3b's `ReplaceFileDialog` from it and the status from `describeSaveStatus`. Save to file goes away everywhere: command, menu item, `DiagramCommands.saveToFile` and the controller's `saveToFile`; the problem toasts' action opens Save as instead.
- Files:
  - `apps/web/src/lib/storage/storage-adapter.ts`: `DiagramSummary` gains `/** Set while Download is the diagram's save place (D4); Save downloads this file again. */ downloadFileName?: string | null;` (older records have none).
  - `apps/web/src/lib/storage/file-storage.ts`: `FileSystemAccess.showDirectoryPicker?: (options: { id: string; mode: "readwrite" }) => Promise<FileSystemDirectoryHandle>` (bound in `browserFileSystemAccess`); getter `canChooseFolders` (`showDirectoryPicker !== undefined`); `async chooseFolder(): Promise<FileSystemDirectoryHandle | null>` (`{ id: "dbtablesketch-save", mode: "readwrite" }`, null when cancelled, as `chooseFile` does); `export async function hasFileNamed(folder, fileName): Promise<boolean>` (`getFileHandle(fileName)`, false on `NotFoundError`); `download(bytes, fileName): void` passing to `#access.download`. Remove `FileStorage.save` and `SavedFile` once nothing uses them.
  - `apps/web/src/lib/features/diagrams/saving-preferences.svelte.ts`: `lastSavePlace = $state<SavePlace | null>(null)`, stored and read like the other fields (PG-11.2: remembered in this browser).
  - `diagram-storage-controller.svelte.ts`:
    ```ts
    downloadFileName = $state<string | null>(null);   // from the summary in openSaved; null for a file
    replaceQuestion = $state<{ fileName: string; folderName: string } | null>(null);
    /** Where Save writes now; null for a diagram never saved (Save then opens Save as). */
    get savePlace(): SavePlace | null  // link ? "device" : downloadFileName ? "download" : savedAt ? "browser" : null
    get saveStatus(): SaveStatus       // as PreviewSaving.status: never_saved / saving / unsaved / saved,
                                       // with fileName = link?.fileName ?? downloadFileName
    /**
     * Save as (PG-11.1, PG-11.2, D4, D9). This device asks for a folder first (the dialog's Save click
     * is the gesture), then asks Replace when the name is taken. "cancelled" leaves everything as it was.
     */
    async saveAs(choice: { place: SavePlace; fileName: string }): Promise<SaveAsOutcome>
    // type SaveAsOutcome = { outcome: "saved"; result: SaveResult } | { outcome: "asking" } | { outcome: "cancelled" }
    // device: folder = await files.chooseFolder(); null -> cancelled. name = diagramFileName(choice.fileName).
    //   await hasFileNamed(folder, name) -> keep #choiceToReplace = { folder, name }, replaceQuestion = {...}, "asking".
    //   else #linkToFolder(folder, name)
    // browser: await #dropLink(); downloadFileName = null; result = await save()
    // download: await #dropLink(); downloadFileName = diagramFileName(choice.fileName); result = await save()
    async replaceFile(): Promise<SaveAsOutcome>     // replaceQuestion = null; #linkToFolder(kept folder, name)
    cancelReplace(): void                           // replaceQuestion = null; forget the kept choice
    async #linkToFolder(folder, name) {
      const fileHandle = await folder.getFileHandle(name, { create: true });
      await this.#keepLink({ diagramId: documentId, fileHandle, folderHandle: folder, fileName: name, stamp: null });
      this.downloadFileName = null;
      return { outcome: "saved", result: await this.save({ isOverwriteAllowed: true }) };
    }
    async #dropLink()  // link = null; fileLinks.remove(documentId) (no-op without a link)
    ```
    - `save()`: when `savePlace === null` it does nothing and returns `{ ok: false, reason: "never_saved" }` (add to `SaveResult`); the commands open Save as for it. After the browser write, when `this.downloadFileName` is set, `this.#files.download(bytes, this.downloadFileName)` (part 9 passes `isAutosave` to skip it). `#summary()` includes `downloadFileName: this.downloadFileName`.
    - Remove `saveToFile()`; `unlinkFile()` stays.
  - `diagram-commands.ts` / `create-diagram-commands.ts`: remove `saveToFile`; add `openSaveAs: () => void` (option `openSaveAs` from the editor), `saveAs: (choice) => Promise<void>`, `replaceFile: () => Promise<void>`, `cancelReplace: () => void`. `save()`: a `never_saved` result calls `openSaveAs()`. `reportSaveResult` toasts by place as `announceSave` does on the preview (`preview-editor.svelte`, browser `savedInBrowser`, device `savedToFile(path)`, download `downloaded(name)`); the problem toasts' action becomes `{ label: messages.saving.saveAsInstead ("Save as..."), onClick: openSaveAs }`. `saveAs` closes the dialog and reports only on `"saved"`; the sample (no controller) toasts `sampleNotSaved` as today.
  - `layout-state.svelte.ts`: `isSaveAsDialogOpen = $state(false)`, `openSaveAs()`, `closeSaveAs()` beside the export ones.
  - `commands/command-registry.ts` and `features/shell/menu-bar.svelte`: remove `file.saveToFile` (id and list entry). `editor-commands.ts`: `file.saveAs` (`labels.saveAs`, `Mod+Shift+S`, `worksWhileTyping`, `isAvailable: canSave`, `run: () => diagramCommands.openSaveAs()`) in place of `file.saveToFile`.
  - `diagram-editor.svelte`: `savedState = $derived(describeSaveStatus(controller.saveStatus, now))` (replaces `:513` to `:523`); `<EditorTopBar ... onSaveStatusClick={() => void diagramCommands.save()}>`; `<SaveAsDialog isOpen={layout.isSaveAsDialogOpen} onOpenChange={(isOpen) => { if (!isOpen) layout.closeSaveAs(); }} {diagramName} places={savePlacesFor(storage.files.canChooseFolders)} lastPlace={preferences.lastSavePlace} onSave={(choice) => void diagramCommands.saveAs(choice)} />` with `const preferences = new SavingPreferences()`, and `saveAs` also calling `preferences.update({ lastSavePlace: choice.place })` on `"saved"`; `<ReplaceFileDialog>` from `controller.replaceQuestion`.
  - `i18n/en.ts`: `saving.saveAsInstead: "Save as..."`; remove `menus.saveToFile` and `saving.saveToFileInstead` when unused; `saving.notSavedYet` goes if unused (the status uses `saveStatus.neverSaved`).
  - Tests: a helper in `tests/e2e/diagram-files.ts`: `export async function downloadWithSaveAs(page: Page): Promise<string>` (File > Save as..., the "Download" radio, Save, returns the downloaded text); `withoutFileSystemAccess` also removes `showDirectoryPicker`. Every test in the Known facts list moves to it (adding `withoutFileSystemAccess` where the test had the API) or to `useDeviceFiles` with Save as > This device; update status text expectations ("saved now" is now "saved now · in this browser" for browser diagrams).
  - `apps/web/tests/e2e/saving-save-as.spec.ts` (new): part 1's preview tests run on both pages with `sides` from `canvas-behavior-pages.ts`, plus the real editor's own.
- Clean stop point: after the controller, commands and unit tests are committed locally (step 3), before the e2e updates.
- Test titles: unit (controller) `PG-11.1 Save as to This device asks for a folder and links the file in it`, `PG-11.1 a name already in the folder asks Replace first`, `PG-11.1 Save as to Browser drops the link`, `PG-11.1 Download keeps the diagram in the browser and downloads it on every Save (D4)`, `PG-11.2 Save as moves the diagram's save place`, `PG-11.3 the status names the place and Save on a never saved diagram asks for Save as`; unit (preferences) `PG-11.2 the place used last is remembered in this browser`; e2e both pages `PG-11.1 File > Save as and Mod+Shift+S open the Save as dialog with the diagram's name`, `PG-11.1 without the File System Access API Download replaces This device`, `PG-11.2 the place used last is selected the next time`, `PG-11.3 an edit shows unsaved changes and a click on the status saves`; e2e real editor `PG-11.1 Save as to This device writes the file in the chosen folder and shows it in the top bar`, `PG-11.3 a diagram opened from an SQL file opens Save as on its first Save`.
- Pattern to copy: `PreviewSaving.save`, `saveAs`, `replaceFile` (`preview-saving.svelte.ts`), the preview's wiring at `preview-editor.svelte:183` to `:201` and `:916`, `tests/e2e/canvas-behavior-pages.ts` (`sides`).

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: the save place on the controller, Save as, the status, with unit tests; run the touched folders' vitest.
3. Commit this much locally without pushing, with Handoff saying where it stopped (`feat:[#409] Save as and the save place in the storage controller`); the e2e tests still name Save to file until step 4, so CI would fail on it. Clean stop point.
4. Update the existing e2e tests the Known facts name; move part 1's e2e tests onto both pages in `saving-save-as.spec.ts`; `bun run check`.
5. Add a CHANGELOG line. Commit (`feat:[#409] Save as with This device, Browser or Download, and a save status that saves`) with Status and Handoff, push, wait for CI.

## Done when

- PG-11.1 to PG-11.3 have passing tests on both pages in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
