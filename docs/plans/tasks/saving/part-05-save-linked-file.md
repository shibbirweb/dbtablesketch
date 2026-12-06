# Part 5: Save a linked file

## Goal

On the real editor, a diagram opened from a `.dbts.json` file or saved with Save to file is linked to it (PG-09.5); Save (Mod+S) on a linked diagram writes browser storage and the file (PG-09.6); the write permission (on the folder's handle when the link has one, D9) is asked on the click itself, before the diagram is serialized, and the recovery draft stays until the file is written (PG-09.9). A refused permission or a missing file still saves browser storage and says the file was not written, offering Save to file. The changed on disk check and Unlink file come in part 6.

## Read first

- `README.md` and Handoff from part 4.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 37, 38 and 41.
- `apps/web/src/lib/storage/file-storage.ts` lines 100 to 175.
- `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` lines 110 to 290.
- `apps/web/src/lib/features/diagrams/create-diagram-commands.ts` lines 40 to 100.

## Known facts

- `FileStorage.save` asks permission inside `canWrite` only after the bytes are made (`file-storage.ts:102` to `:131`, `:150` to `:161`); the controller's `saveToFile` serializes first (`diagram-storage-controller.svelte.ts:256` to `:289`). Checked 2026-12-06 on `acba9b1`.
- `fileHandle` lives only in the controller's memory today (`diagram-storage-controller.svelte.ts:58`), so a reload loses the link.

- Part 4 (`8c6b9a4`): `storage/file-links.ts` has `FileStamp`, `FileLink { diagramId, fileHandle, folderHandle, fileName, stamp }`, `FileLinks` (`read`, `list`, `write`, `updateStamp`, `remove`), `stampOf(file)`, `isSameStamp`; `AppStorage.fileLinks` exists (`storage/storage-context.ts`). Part 3b: `LinkedFile`, `linkedFilePath` in `features/diagrams/save-places.ts`; `EditorTopBar` takes `linkedFile?: LinkedFile | null` (the real editor renders `<EditorTopBar {diagramName} {savedState}>` at `diagram-editor.svelte:771`).
- The controller is built at `diagram-editor.svelte:106` to `:113`; its unit tests build it in `browser()` (`diagram-storage-controller.svelte.test.ts:73` to `:96`) with `fakeFileHandle(name)` (`:29` to `:50`) whose permission calls always say granted, and expect `save()` to equal `{ ok: true }` (for example `:128`).
- `file.save` and `file.saveToFile` are registered in `commands/editor-commands.ts:145` to `:160` with `diagramCommands.save()` and `saveToFile()`.
- A plain object cannot be stored in IndexedDB as a handle in the browser (it holds functions), so e2e tests cannot use fake handles once links are stored. The browser's origin private file system (`navigator.storage.getDirectory()`) gives real `FileSystemFileHandle`s and `FileSystemDirectoryHandle`s that IndexedDB stores, that write with `createWritable` and whose permission calls answer "granted"; e2e tests return them from faked pickers.

## Code

- Approach: the controller keeps the diagram's `FileLink` (read from `FileLinks` on open, written when a file is opened or saved with Save to file). Save asks the link's write permission first, on the click, then serializes once and writes browser storage, then the file. A file problem never stops the browser save; it keeps the recovery draft and the unsaved mark, and the toast offers Save to file. Save to file keeps its file picker until part 7 replaces it with Save as.
- Files:
  - `apps/web/src/lib/storage/file-storage.ts`:
    ```ts
    /** Why a linked file was not written (PG-09.6). */
    export type LinkedFileProblem = "permission_denied" | "file_missing" | "write_failed";
    // OpenedFile gains: stamp: FileStamp | null   (openedFileFromFile sets stampOf(file))
    /**
     * Asks for write permission on the link's folder, or its file when it has no folder (D9, D10).
     * Call it first in a click handler, before anything else is awaited (PG-09.9).
     */
    export async function askWritePermission(link: Pick<FileLink, "fileHandle" | "folderHandle">): Promise<boolean>
    // permissionHandle = link.folderHandle ?? link.fileHandle; same logic as canWrite (:150 to :161):
    // query, then request when not granted; no permission functions means granted
    /** Writes the bytes and returns the file's stamp after writing; FileStorage's own writeFile. */
    export async function writeLinkedFile(fileHandle: FileSystemFileHandle, bytes: ArrayBuffer): Promise<FileStamp>
    // await writeFile(handle, bytes); return stampOf(await handle.getFile())
    /** The problem an error from writing a linked file stands for. */
    export function linkedFileProblemOf(error: unknown): LinkedFileProblem
    // DOMException NotFoundError -> "file_missing"; NotAllowedError -> "permission_denied"; else "write_failed"
    ```
  - `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts`:
    - `ControllerOptions.fileLinks: FileLinks`.
    - Replace `fileHandle` (`:58`) with `link = $state.raw<FileLink | null>(null)` and `get linkedFile(): LinkedFile | null` (`{ folderName: link.folderHandle?.name ?? null, fileName: link.fileName }`). `saveToFile` reads `this.link?.fileHandle ?? null` where it read `this.fileHandle`.
    - `openSaved`: after the bytes open, `this.link = await this.#fileLinks.read(diagramId).catch(() => null)`.
    - `openFile`: for a non-SQL file with a handle, `this.link = { diagramId: documentId, fileHandle: file.handle, folderHandle: null, fileName: file.name, stamp: file.stamp }` and `await this.#fileLinks.write(this.link).catch(() => undefined)` (a blocked storage keeps the link for this visit only); an SQL file sets `link = null`.
    - `SaveResult`'s ok case becomes `{ ok: true; fileProblem: LinkedFileProblem | null }`.
    - `save()`:
      ```ts
      if (this.#session.isReadOnly) return { ok: false, reason: "read_only" };
      const link = this.link;
      // PG-09.9: the browser shows its permission prompt only during the click, so ask first.
      const mayWriteFile = link ? await askWritePermission(link) : false;
      this.isSaving = true;
      try {
        const bytes = await this.#session.serialize();
        const summary = await this.#summary(this.#now());
        try { await this.#storage.save(summary.id, bytes, summary); }
        catch (error) { /* as today: unwritten, storageProblem, return storage result */ }
        this.storageProblem = null;
        this.savedAt = summary.savedAt;
        let fileProblem: LinkedFileProblem | null = null;
        if (link) {
          if (!mayWriteFile) fileProblem = "permission_denied";
          else {
            try {
              const stamp = await writeLinkedFile(link.fileHandle, bytes);
              this.link = { ...link, stamp };
              await this.#fileLinks.updateStamp(link.diagramId, stamp).catch(() => undefined);
            } catch (error) { fileProblem = linkedFileProblemOf(error); }
          }
        }
        this.#hasUnwrittenChanges = fileProblem !== null;
        this.#rememberBytes(bytes, summary.id);
        if (fileProblem === null) {
          // Every change is in browser storage and the file: the draft is no longer needed.
          this.#draftWriter.cancel(); this.recoveryDraft = null;
          await this.#recoveryDrafts.remove(summary.id).catch(() => undefined);
        }
        return { ok: true, fileProblem };
      } finally { this.isSaving = false; }
      ```
      (`hasUnsavedChanges` stays true after a file problem, so leaving still asks; PG-08.4.)
    - `saveToFile()`: when there is a link, `await askWritePermission(this.link)` before `serialize` (PG-09.9); after a `method: "file"` save, the link moves to the saved file: `{ diagramId: documentId, fileHandle: saved.handle, folderHandle: null, fileName: saved.name, stamp: stampOf(await saved.handle.getFile()) }`, written to `FileLinks` (PG-09.8's "Save to file to another file moves the link", tested in part 6).
  - `apps/web/src/lib/features/diagrams/create-diagram-commands.ts` `save()` (`:66` to `:86`): `result.ok` with `fileProblem === null` toasts `messages.saving.savedToFile(linkedFilePath(controller.linkedFile))` when linked, else `savedInBrowser` as today; with a problem `toast.error(messages.saving.fileNotWritten(fileName), { description: messages.linkedFileProblems[problem], duration: storageProblemToastMilliseconds, action: { label: messages.saving.saveToFileInstead, onClick: () => void saveToFile() } })`.
  - `apps/web/src/lib/features/shell/diagram-editor.svelte`: pass `fileLinks: storage.fileLinks` to the controller; `<EditorTopBar {diagramName} {savedState} linkedFile={controller.linkedFile}>`.
  - `apps/web/src/lib/i18n/en.ts`: `saving.fileNotWritten: (fileName) => \`Saved in this browser, but ${fileName} was not written\``; `linkedFileProblems: { permission_denied: "The browser was not allowed to change the file. Save again and allow it, or use Save to file.", file_missing: "The file was moved or deleted. Use Save to file to save it again.", write_failed: "The file could not be written. Use Save to file to save it somewhere else." }`.
  - Unit tests in `diagram-storage-controller.svelte.test.ts`: `browser()` gains a `FileLinks` over the same database and passes it; update the `{ ok: true }` expectations to `{ ok: true, fileProblem: null }`. `fakeFileHandle(name, options?: { permission?: "granted" | "denied"; isMissing?: boolean; events?: string[] })`: `requestPermission` pushes `"permission"` to `events` and answers `options.permission`; `queryPermission` answers `"prompt"` when denied; `createWritable` throws `new DOMException("", "NotFoundError")` when missing and pushes `"write"`. Spy the order with `session.serialize` wrapped to push `"serialize"`.
  - `apps/web/tests/e2e/device-files.ts` (new), helpers over the origin private file system:
    ```ts
    /** Pickers return real handles from the origin private file system, so links can be stored. */
    export async function useDeviceFiles(page: Page): Promise<void>
    // addInitScript: showOpenFilePicker = async () => [await fileHandleAt(sessionStorage.getItem("e2e.openFile"))];
    // showSaveFilePicker = async ({ suggestedName }) => fileHandleAt(sessionStorage.getItem("e2e.saveFile") ?? suggestedName, { create: true });
    // showDirectoryPicker = async () => root.getDirectoryHandle(sessionStorage.getItem("e2e.folder") ?? "Projects", { create: true });
    // fileHandleAt(path, options) walks "Projects/orders.dbts.json" from navigator.storage.getDirectory()
    export async function putDeviceFile(page: Page, path: string, text: string): Promise<void>
    export async function readDeviceFile(page: Page, path: string): Promise<string | null>  // null when missing
    export async function deleteDeviceFile(page: Page, path: string): Promise<void>
    export async function chooseDeviceFile(page: Page, kind: "open" | "save", path: string): Promise<void>  // sets the sessionStorage key
    /** The next permission request is refused (FileSystemHandle.prototype query "prompt", request "denied"). */
    export async function refuseFilePermission(page: Page): Promise<void>
    ```
    The page must be on the app's origin before `putDeviceFile` (call after the first `goto`).
  - `apps/web/tests/e2e/saving-linked-files.spec.ts` (new).
- Test titles: unit `PG-09.5 a diagram opened from a file stays linked after the page is opened again`, `PG-09.6 Save on a linked diagram writes browser storage and the file in the saved file format`, `PG-09.6 a refused permission or a missing file still saves browser storage and reports the file problem`, `PG-09.9 Save asks the write permission before the diagram is serialized`, `PG-09.9 the recovery draft stays until the file is written`, `an SQL file opened from the computer is never linked`; e2e `PG-09.5 a .dbts.json file opened with File > Open stays linked after a reload`, `PG-09.6 Mod+S writes the linked file and browser storage`, `PG-09.6 a deleted linked file still saves to the browser and offers Save to file`, `PG-09.9 a refused permission keeps the recovery draft and the unsaved changes`, `PG-09.5 the top bar shows the linked file's name with a file icon`.
- Pattern to copy: `canWrite` (`file-storage.ts:150` to `:161`) for the permission, the storage problem toast (`create-diagram-commands.ts:76` to `:84`), `tests/e2e/browser-storage.ts:31` to `:65` (code run in the page with `page.evaluate`), `tests/e2e/open-and-save.spec.ts:51` (File > Open steps).

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: the permission step, the controller's linked save and link keeping, the commands' messages, with unit tests; run the touched folders' vitest.
3. `saving-linked-files.spec.ts` with the Code section's tests (a faked File System Access API); `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#248] Save writes a linked file too, asking permission on the click`) with Status and Handoff, push, wait for CI.

## Done when

- PG-09.5, PG-09.6 and PG-09.9 have passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
