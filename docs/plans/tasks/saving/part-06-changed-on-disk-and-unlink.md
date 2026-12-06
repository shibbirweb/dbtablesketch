# Part 6: Changed on disk and Unlink

## Goal

Before writing a linked file, Save compares the file with the stamp kept at the last read or write; when it changed, part 3's question asks Overwrite, Open the file's version or Cancel, and nothing is overwritten silently (PG-09.7). A linked diagram shows its file name in the diagram list and at the top of the File menu, File > Unlink file stops writing to it, and Save to file to another file moves the link (PG-09.8), as approved on the preview.

## Read first

- `README.md` and Handoff from part 5.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 39 and 40.
- The files part 5's Handoff names, and part 2's and 3's components for the menu items and the question.

## Known facts

- The diagram list's card is `features/diagrams/saved-diagram-card.svelte`; the list state is `features/diagrams/diagram-list-state.svelte.ts`. Checked 2026-12-06 on `acba9b1`.

- Part 5 (`1edab7a`): the controller's `save()` (`diagram-storage-controller.svelte.ts:273`) asks `askWritePermission(link)` first, then serializes, writes browser storage and calls `#writeLinkedFile(link, bytes)` (`:392`), which keeps the new stamp in `link` and `FileLinks`; `#keepLink(link)` (`:404`) sets and stores a link. `link.stamp` is set on open (from the file) and after every write. `SaveResult` ok is `{ ok: true; fileProblem }`. `file-storage.ts` has `askWritePermission`, `writeLinkedFile`, `linkedFileProblemOf`; `file-links.ts` has `stampOf`, `isSameStamp`.
- The preview registers `file.linkedFile` (label `labels.linkedFile(linkedFilePath(...))`, `isAvailable` while linked) and `file.unlinkFile` (toast `messages.saving.unlinked(name)`) at `preview-editor.svelte:350` and `:388`, with `unlinkFileFromPreview` at `:251`; its `FileChangedDialog` renders at `:952`. The real editor's File commands are in `commands/editor-commands.ts:145` to `:175`, built from `DiagramCommands` (`features/diagrams/diagram-commands.ts`).
- The list page makes `provideDiagramListState(storage.diagrams)` (`routes/+page.svelte:42`) and renders `SavedDiagramCard {diagram} {now} onRename onDelete` (`:203`); the card's meta line is `saved-diagram-card.svelte:44` to `:49`.
- e2e: `tests/e2e/device-files.ts` has `useDeviceFiles`, `putDeviceFile`, `readDeviceFile`, `deleteDeviceFile`, `chooseDeviceFile`, `refuseFilePermission`; writing a device file again changes its `lastModified`.

## Code

- Approach: Save reads the linked file's stamp right after the permission and before anything is serialized; a different stamp stops the save and sets a question on the controller, which the editor shows with part 3's `FileChangedDialog`. Overwrite saves again with the check skipped; Open the file's version opens the file's bytes. Unlink removes the link. The list reads every link once to show file names.
- Files:
  - `apps/web/src/lib/storage/file-storage.ts`: `export async function readFileStamp(handle: FileSystemFileHandle): Promise<FileStamp | null>` (`stampOf(await handle.getFile())`; null on `NotFoundError`, other errors thrown) and `export async function readLinkedFile(handle): Promise<{ bytes: ArrayBuffer; stamp: FileStamp }>`.
  - `diagram-storage-controller.svelte.ts`:
    - `SaveResult` gains `| { ok: false; reason: "file_changed"; fileName: string }`.
    - `fileChangedQuestion = $state<{ fileName: string } | null>(null)`.
    - `save(options: { isOverwriteAllowed?: boolean } = {})`: after `askWritePermission`, when `link && mayWriteFile && link.stamp && !options.isOverwriteAllowed`: `const current = await readFileStamp(link.fileHandle).catch(() => null)`; when `current !== null && !isSameStamp(current, link.stamp)`: `this.fileChangedQuestion = { fileName: linkedFilePath(this.linkedFile) }`, `this.#hasUnwrittenChanges = true`, return `{ ok: false, reason: "file_changed", fileName }` before `isSaving` is set (nothing serialized, nothing written; the recovery draft keeps the work). A missing file (null) goes on to the write, which reports `file_missing` as in part 5.
    - `async overwriteChangedFile(): Promise<SaveResult>`: clears the question, returns `this.save({ isOverwriteAllowed: true })`.
    - `async openFileVersion(): Promise<void>`: clears the question; `const { bytes, stamp } = await readLinkedFile(link.fileHandle)`; `await this.#open(() => this.#openBytes(bytes))`; then `this.link = { ...link, stamp }` with `FileLinks.updateStamp`, and `this.#hasUnwrittenChanges = true` (browser storage still holds the older version until the next Save).
    - `cancelFileChanged(): void`: clears the question.
    - `async unlinkFile(): Promise<string | null>`: returns null without a link; else keeps `linkedFilePath(this.linkedFile)`, sets `link = null`, `await this.#fileLinks.remove(diagramId).catch(() => undefined)`, returns the path.
  - `diagram-commands.ts` (`DiagramCommands`) gains `overwriteChangedFile: () => Promise<void>`, `openFileVersion: () => Promise<void>`, `cancelFileChanged: () => void`, `unlinkFile: () => Promise<void>`, `isLinked: () => boolean`, `linkedFilePath: () => string | null`. `create-diagram-commands.ts` implements them (no-ops and `false` / null without a controller, as for the sample): `save()` and `overwriteChangedFile()` share one `reportSaveResult(result)` that does today's toasts and does nothing for `file_changed` (the question shows); `openFileVersion()` toasts `messages.fileChanged.opened(path)`; `unlinkFile()` toasts `messages.saving.unlinked(path)`.
  - `commands/editor-commands.ts`: register `file.linkedFile` (`get label() { return labels.linkedFile(diagramCommands.linkedFilePath() ?? ""); }`, `isAvailable: () => diagramCommands.isLinked()`) and `file.unlinkFile` (`isAvailable: () => diagramCommands.isLinked() && diagramCommands.canSave()`, `run: () => void diagramCommands.unlinkFile()`), as the preview does.
  - `features/shell/diagram-editor.svelte`: render `<FileChangedDialog isOpen={controller.fileChangedQuestion !== null} fileName={controller.fileChangedQuestion?.fileName ?? ""} onOverwrite={() => void diagramCommands.overwriteChangedFile()} onOpenFileVersion={() => void diagramCommands.openFileVersion()} onCancel={() => diagramCommands.cancelFileChanged()} />` next to the other dialogs.
  - `diagram-list-state.svelte.ts`: constructor `(storage: StorageAdapter, fileLinks: FileLinks | null = null)`; `linkedFilePaths = $state.raw<ReadonlyMap<string, LinkedFile>>(new Map())`, filled in `load()` from `fileLinks.list()` (`{ folderName: link.folderHandle?.name ?? null, fileName: link.fileName }` by `diagramId`; a failed read leaves the map empty); `remove()` also drops the entry. `provideDiagramListState(storage, fileLinks?)`; `routes/+page.svelte:42` passes `storage.fileLinks`.
  - `saved-diagram-card.svelte`: prop `linkedFile: LinkedFile | null`; when set, a second meta line `<p class="mt-0.5 flex min-w-0 items-center gap-1 font-mono text-xs text-muted-foreground" data-linked-file-name>` with the folder or file icon (as in `linked-file-badge.svelte`) and `linkedFilePath(linkedFile)` in a `truncate` span with `title` the path; `+page.svelte` passes `linkedFile={diagramList.linkedFilePaths.get(diagram.id) ?? null}`.
- Test titles: unit (controller) `PG-09.7 Save asks first when the linked file changed on disk and writes nothing`, `PG-09.7 Overwrite writes the file after the question`, `PG-09.7 Open the file's version shows the file's diagram and keeps it unsaved in the browser`, `PG-09.8 Unlink file stops writing to the file and removes the link`, `PG-09.8 Save to file to another file moves the link`; unit (list) `PG-09.8 the list knows each linked diagram's folder and file`; e2e in `saving-linked-files.spec.ts`: `PG-09.7 a linked file changed on disk asks before Save writes it`, `PG-09.7 Cancel keeps the file on disk as it was`, `PG-09.8 the diagram list and the File menu show the linked file's name`, `PG-09.8 File > Unlink file keeps the file and stops writing to it`, `PG-09.8 Firefox and Safari have no linked files: Save writes browser storage` (with `withoutFileSystemAccess`).
- Pattern to copy: the storage problem toast in `create-diagram-commands.ts` (`save()`), the preview's commands at `preview-editor.svelte:350` and `:388`, part 5's tests in `saving-linked-files.spec.ts`.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. Add the Code section's tests to `saving-linked-files.spec.ts`, on both pages where the preview has the behavior; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#248] a file changed on disk is never overwritten silently; Unlink file`) with Status and Handoff, push, wait for CI.

## Done when

- PG-09.7 and PG-09.8 have passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
