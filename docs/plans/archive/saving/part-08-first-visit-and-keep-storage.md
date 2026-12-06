# Part 8: First visit and keeping storage

## Goal

On the first visit, before anything is saved, the app asks where new diagrams are saved (This device, Browser or Decide later), remembers the answer, lets Preferences change it and turn the question off (PG-11.4, D6); new diagrams follow the answer (D5). The first save asks the browser to keep the app's storage (`navigator.storage.persist()`), and when the browser says no the diagram list shows a short note suggesting a file (PG-08.8).

## Read first

- `README.md` (D5, D6) and Handoff from part 7.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 26 and 53.
- `apps/web/src/lib/features/diagrams/create-new-diagram.ts` and `new-diagram-dialog.svelte`.
- `apps/web/src/routes/+page.svelte`.
- The files part 3's Handoff names (the question and Preferences).

## Known facts

- A new diagram is saved to browser storage right away by `createNewDiagram` (`create-new-diagram.ts:22` to `:39`). Checked 2026-12-06 on `acba9b1`.

- Part 3 (preview): `SavingPreferences` (`features/diagrams/saving-preferences.svelte.ts`: `newDiagramPlace`, `isFirstVisitQuestionOn`, `isAutosaveOn`, `lastSavePlace`, `shouldAskOnFirstVisit`, `answerFirstVisit`, `update`, `newDiagramPlaceChoices(canWriteFiles)`), `FirstVisitDialog { isOpen, canWriteFiles, onAnswer }`, `PreferencesDialog { isOpen, onOpenChange, preferences, canWriteFiles }`; the preview opens them at `preview-editor.svelte:215` and `:941` to `:950`, with `file.preferences` registered there. Every e2e test starts with the question answered (Browser, question off) through `use.storageState` from `tests/e2e/first-visit-answered.ts`; first-visit tests reset it with `test.use({ storageState: { cookies: [], origins: [] } })`.
- Part 7 (`8144174`): `diagram-editor.svelte:232` makes `savingPreferences`; `FileStorage` has `canChooseFolders`, `chooseFolder()`, `hasFileNamed(folder, name)`; `ReplaceFileDialog { isOpen, fileName, folderName, onReplace, onCancel }`; `diagramFileName(typedName)` in `save-places.ts`; `FileLinks.write`, `writeLinkedFile(handle, bytes)` returning the stamp. The controller's `openFile(file)` opens handed-off bytes; a `.dbts.json` with no handle and no browser copy is never saved (`savePlace` null, status "not saved yet", Save opens Save as).
- The start page (`routes/+page.svelte`): header `:123` to `:140` (version badge, source link, theme toggle in `ml-auto`), `createDiagram(diagramName, dialect)` at `:63` to `:79` calling `createNewDiagram` then `goto`, the New diagram button at `:164`, the drop hint at `:172` to `:174`, the list section after it. `OpenedFileHandOff.put(diagramId, file)` hands bytes to the editor page (`features/diagrams/opened-files.ts:36`).

## Code

- Approach: the start page and the real editor each show the first-visit question while `shouldAskOnFirstVisit` (the preview keeps its own); Preferences is a header button on the start page and File > Preferences... in the editor. `createNewDiagram` takes the place: Browser as today, This device asks for a folder in the Create click (D5, D9), Decide later hands the bytes to the editor unsaved. A small `StoragePersistence` asks `navigator.storage.persist()` after the first browser save of a page and remembers a refusal for the list's note.
- Files:
  - `apps/web/src/lib/storage/storage-persistence.ts` (new):
    ```ts
    // Keeping the app's storage (PG-08.8): browsers may clear a site's storage to free disk space
    // unless the site is allowed to keep it.
    export const storagePersistenceKey = "dbtablesketch.storage-persistence";
    type StorageManagerLike = Pick<StorageManager, "persist" | "persisted">;
    export class StoragePersistence {
      isRefused = $state(false);                // read from the key ("refused") in the constructor
      #hasAskedOnThisPage = false;
      constructor(options: { storageManager?: StorageManagerLike | null; memory?: Pick<Storage, "getItem" | "setItem"> | null } = {})
      // defaults: globalThis.navigator?.storage ?? null, globalThis.localStorage ?? null
      /** Asks once per page load; a browser without the API counts as granted. */
      async askOnce(): Promise<void>
      // if asked already return; asked = true; no manager -> return
      // granted = (await manager.persisted()) || (await manager.persist()); errors count as refused
      // isRefused = !granted; memory.setItem(key, granted ? "granted" : "refused") (errors ignored)
    }
    ```
    The file is `storage-persistence.svelte.ts` (it uses `$state`).
  - `storage/storage-context.ts`: `AppStorage.persistence: StoragePersistence`, made in `createBrowserAppStorage`.
  - `diagram-storage-controller.svelte.ts`: option `persistence?: StoragePersistence`; after every successful browser write (in `#write`, where `storageProblem` is cleared) `void this.#persistence?.askOnce()`; `diagram-editor.svelte` passes `storage.persistence`.
  - `features/diagrams/create-new-diagram.ts`: options gain `place: "device" | "browser" | "later"`, `fileLinks: FileLinks`, `folder?: { handle: FileSystemDirectoryHandle; fileName: string }` (for device) and `persistence?: StoragePersistence`; it returns `{ diagramId, unsavedFile: OpenedFile | null }`. Browser: as today, then `persistence.askOnce()`. Device: as browser, then `fileHandle = await folder.handle.getFileHandle(folder.fileName, { create: true })`, `stamp = await writeLinkedFile(fileHandle, bytes)`, `fileLinks.write({ diagramId, fileHandle, folderHandle: folder.handle, fileName: folder.fileName, stamp })`. Later: no storage write; `unsavedFile = { name: diagramFileName(diagramName), bytes, handle: null, stamp: null }`.
  - `routes/+page.svelte`:
    - `const savingPreferences = new SavingPreferences()`; `let isFirstVisitOpen = $state(savingPreferences.shouldAskOnFirstVisit)`; `let isPreferencesOpen = $state(false)`; render `<FirstVisitDialog isOpen={isFirstVisitOpen} canWriteFiles={storage.files.canChooseFolders} onAnswer={(answer) => { savingPreferences.answerFirstVisit(answer); isFirstVisitOpen = false; }} />` and `<PreferencesDialog isOpen={isPreferencesOpen} onOpenChange={(isOpen) => (isPreferencesOpen = isOpen)} preferences={savingPreferences} canWriteFiles={storage.files.canChooseFolders} />`.
    - Header: before the theme toggle, `<Button variant="ghost" size="sm" onclick={() => (isPreferencesOpen = true)}><SettingsIcon aria-hidden="true" />{messages.preferences.open}</Button>` (`@lucide/svelte/icons/settings`, label "Preferences").
    - `createDiagram(diagramName, dialect)`: `const place = savingPreferences.newDiagramPlace ?? "later"`; for `"device"` without `storage.files.canChooseFolders` use `"browser"`; device: `const folderHandle = await storage.files.chooseFolder()` as the first await (null: return, the dialog stays open); `fileName = diagramFileName(diagramName)`; when `await hasFileNamed(folderHandle, fileName)` set `replaceQuestion = { folderHandle, fileName, diagramName, dialect }` and return (the `ReplaceFileDialog`'s Replace runs the create with it, Cancel clears it). Then `createNewDiagram({ ..., place, folder, fileLinks: storage.fileLinks, persistence: storage.persistence })`; with an `unsavedFile`, `handOff.put(diagramId, unsavedFile)` before `goto`.
    - Under the drop hint: `{#if storage.persistence.isRefused}<p class="mt-2 text-sm text-muted-foreground" role="note" data-storage-note>{messages.storageNote}</p>{/if}`.
  - `features/shell/diagram-editor.svelte`: the same `FirstVisitDialog` (from `savingPreferences.shouldAskOnFirstVisit`) and `PreferencesDialog`; register `file.preferences` (`labels.preferences`, `run: () => (isPreferencesOpen = true)`) in `editor-commands.ts` through a new `DiagramCommands.openPreferences` (no-op for the sample) or a dependency, as `file.settings` is done.
  - `i18n/en.ts`: `preferences.open: "Preferences"`, `storageNote: "This browser may clear diagrams saved here when the disk runs low. To keep a copy, use Save as > This device or Download in the editor."`.
- Test titles: unit `PG-08.8 the first browser save asks the browser to keep the app's storage once per page`, `PG-08.8 a refusal is remembered for the diagram list`, `PG-08.8 a browser without the API counts as kept`, `PG-11.4 a new diagram in This device's place is written to a file in the chosen folder and linked`, `PG-11.4 a new diagram with Decide later is not saved anywhere`; e2e `saving-first-visit.spec.ts` (each `describe` resetting `storageState`): `PG-11.4 the start page asks on the first visit where new diagrams are saved`, `PG-11.4 Browser saves new diagrams in this browser right away`, `PG-11.4 This device asks for a folder when a new diagram is created and links its file` (with `useDeviceFiles`), `PG-11.4 Decide later keeps a new diagram unsaved until Save as`, `PG-11.4 the answer is remembered and Preferences changes it or turns the question off`, `PG-11.4 File > Preferences in the editor shows the same settings`; e2e `saving-keep-storage.spec.ts`: `PG-08.8 the first Save asks the browser to keep storage` (an init script replacing `navigator.storage.persist` and `persisted` with spies), `PG-08.8 the diagram list says the browser may clear diagrams when it refuses`.
- Pattern to copy: the preview's wiring (`preview-editor.svelte:215` to `:222`, `:941` to `:950`), `saving-preferences.svelte.ts` (constructor defaults and storage errors ignored), `saving-dialogs-preview.spec.ts` (first-visit steps and the `storageState` reset).

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. `saving-first-visit.spec.ts` and `saving-keep-storage.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#409] ask where new diagrams are saved, Preferences, and keep the app's storage`) with Status and Handoff, push, wait for CI.

## Done when

- PG-11.4 and PG-08.8 have passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
