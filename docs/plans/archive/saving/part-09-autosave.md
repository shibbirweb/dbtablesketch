# Part 9: Autosave

## Goal

A diagram saved to the browser or a linked file saves itself about a second after editing stops and at least every 20 seconds while editing goes on, shown in the save status (PG-17.1); on by default, switched in the File menu and Preferences, remembered in this browser (PG-17.2); never asks for file permission by itself (PG-17.3); never overwrites a file changed on disk, pauses while read-only and is off for a diagram never saved (PG-17.4). With Download as the place it writes only browser storage (D4).

## Read first

- `README.md` (D4) and Handoff from part 8.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 55 to 64.
- `apps/web/src/lib/storage/recovery-drafts.ts` (`DraftWriter`, the debounce pattern).
- The files parts 5 to 7's Handoff names.

## Known facts

- `DraftWriter` writes a recovery draft a short delay after the last change (`recovery-drafts.ts`), scheduled by `controller.noteChange()` (`diagram-storage-controller.svelte.ts:132` to `:137`). Checked 2026-12-06 on `acba9b1`.

- Parts 5 to 8 (`55fda65`): the controller's `save(options)` (`diagram-storage-controller.svelte.ts:363`) returns `never_saved` without a save place and otherwise runs `#write(options)` (`:374`), which asks `askWritePermission(link)` first, checks the stamp (sets `fileChangedQuestion`), writes browser storage, asks `persistence.askOnce()`, writes the linked file or downloads (`downloadFileName`), then clears the draft. `savePlace`, `saveStatus` and `isSaving` drive the status. `noteChange()` runs from an `$effect` while `session.isDirty && tabLock.isEditingHere` (`diagram-editor.svelte:562` to `:568`). `savingPreferences.isAutosaveOn` exists and the Preferences dialog writes it on both pages; the real editor registers no `file.autosave` (the preview does at `preview-editor.svelte:381` to `:386`, `isChecked` and `run` toggling `preferences.update`).
- `askWritePermission` asks with `requestPermission` when `queryPermission` is not granted (`storage/file-storage.ts:161` to `:174`): a request outside a click is what PG-17.3 forbids.
- The preview autosaves 1 s after the last change and skips a linked file changed on disk (`preview-saving.svelte.ts:100` to `:121`); it has no 20 s longest wait and no permission state (the preview never reloads permissions).
- `saving-save-as.spec.ts:142`, the PG-11.3 test on both pages, turns Autosave off only on the preview (`if (side === "preview")`).
- Part 8's note: the New diagram dialog's description says "An empty diagram, saved in this browser right away." (`i18n/en.ts`, `newDiagramDialog.description`), wrong for This device and Decide later.

## Code

- Approach: a small timer class owns the timing (1 s quiet, 20 s longest wait, one save at a time); the controller decides whether an autosave may run and runs `#write({ isAutosave: true })`, which never requests permission, never opens the changed file question and never downloads: when the file cannot be written then, browser storage is still written and the file waits for a click (PG-17.3, PG-17.4). Toggle in the File menu and Preferences share `savingPreferences.isAutosaveOn`.
- Files:
  - `apps/web/src/lib/features/diagrams/autosave-timer.ts` (new):
    ```ts
    // Autosave timing (PG-17.1): a save about a second after editing stops, and at least every 20
    // seconds while editing goes on. One save runs at a time; changes during it start the timing again.
    export class AutosaveTimer {
      constructor(options: { save: () => Promise<void>; quietMilliseconds?: number; longestWaitMilliseconds?: number })
      // defaults 1000 and 20_000
      noteChange(): void
      // restart the quiet timer; start the longest-wait timer only when none runs
      cancel(): void       // clears both timers and a waiting rerun
      // #fire(): clear both timers; when a save runs, remember to fire again after it; else await save()
    }
    ```
  - `apps/web/src/lib/storage/file-storage.ts`: `export async function hasWritePermission(link): Promise<boolean>` (`queryPermission` only on the folder or file handle, never `requestPermission`; no permission functions means true).
  - `diagram-storage-controller.svelte.ts`:
    - option `isAutosaveOn?: () => boolean` (default `() => false`, so tests opt in); `readonly #autosaveTimer = new AutosaveTimer({ save: () => this.#autosave(), quietMilliseconds: options.autosaveQuietMilliseconds, longestWaitMilliseconds: options.autosaveLongestWaitMilliseconds })`.
    - `isWaitingForFilePermission = $state(false)`: true after an autosave could not write the linked file for lack of permission; cleared by any write of the file.
    - `get canAutosave(): boolean` = `isAutosaveOn() && !session.isReadOnly && savePlace !== null && fileChangedQuestion === null && status === "ready"`.
    - `noteChange()`: as today, then `if (this.canAutosave) this.#autosaveTimer.noteChange()`.
    - `stopAutosave(): void` (`#autosaveTimer.cancel()`), called by the editor when Autosave is turned off and in its teardown.
    - `async #autosave(): Promise<void>`: return unless `canAutosave && hasUnsavedChanges`; `await this.#write({ isAutosave: true })`.
    - `#write(options: { isOverwriteAllowed?: boolean; isAutosave?: boolean })`: with `isAutosave`, `mayWriteFile = link ? await hasWritePermission(link) : false`, and set `isWaitingForFilePermission = Boolean(link) && !mayWriteFile`; a changed stamp does not set `fileChangedQuestion` but skips the file (`fileProblem = "file_changed_on_disk"` kept only inside the controller, browser storage still written); no download. The draft is kept and `#hasUnwrittenChanges` stays true whenever the file was not written, as for Save.
    - `saveStatus` unchanged; the top bar gets a hint when waiting (below).
  - `features/shell/diagram-editor.svelte`: pass `isAutosaveOn: () => savingPreferences.isAutosaveOn` to the controller; `$effect(() => { if (!savingPreferences.isAutosaveOn) untrack(() => controller.stopAutosave()); })`; `stopAutosave()` in the teardown next to `tabLock.close()`; `EditorTopBar` gets `saveStatusHint={controller.isWaitingForFilePermission ? messages.saveStatus.clickToAllowFile : undefined}`.
  - `features/shell/editor-top-bar.svelte`: optional prop `saveStatusHint?: string`, used as the status button's `title` instead of "Save now" when set, and shown after the status text as ` · ${hint}` in the same span (`data-save-status-hint`).
  - `commands/editor-commands.ts`: dependency `autosave: { isOn: () => boolean; toggle: () => void }`; register `{ id: "file.autosave", label: labels.autosave, isChecked: () => autosave.isOn(), run: () => autosave.toggle() }` as the preview does; the editor passes `{ isOn: () => savingPreferences.isAutosaveOn, toggle: () => savingPreferences.update({ isAutosaveOn: !savingPreferences.isAutosaveOn }) }`.
  - `i18n/en.ts`: `saveStatus.clickToAllowFile: "click to let the browser save to the file"`; `newDiagramDialog.descriptions: { device: "An empty diagram, saved as a file in a folder you choose next.", browser: "An empty diagram, saved in this browser right away.", later: "An empty diagram, kept as a recovery draft until you save it." }` replacing `description`; `new-diagram-dialog.svelte` takes `newDiagramPlace: NewDiagramPlace | null` (null reads as later) and `routes/+page.svelte` passes `savingPreferences.newDiagramPlace`.
  - `tests/e2e/device-files.ts`: `askFilePermissionAgain(page)`: an init script where `queryPermission` answers "prompt" until `requestPermission` is called, which answers "granted" from then on (as after a reload in Chrome).
  - `tests/e2e/saving-save-as.spec.ts:142`: drop the `if (side === "preview")` around turning Autosave off.
  - `apps/web/tests/e2e/saving-autosave.spec.ts` (new).
- Test titles: unit (`autosave-timer.test.ts`, fake timers) `PG-17.1 saves a second after the last change`, `PG-17.1 saves at least every 20 seconds while changes go on`, `one save runs at a time and a change during it saves again after`, `cancel stops a waiting save`; unit (controller) `PG-17.1 an edit in a browser diagram saves itself`, `PG-17.2 with autosave off nothing saves by itself`, `PG-17.3 autosave never requests file permission and still writes browser storage`, `PG-17.4 autosave skips a linked file changed on disk without asking`, `PG-17.4 autosave pauses while the diagram is read-only and is off for a diagram never saved`, `PG-17.1 autosave never downloads a Download diagram again`; e2e `PG-17.1 an edit saves itself about a second later and the status shows it` (both pages, `sides`), `PG-17.2 File > Autosave switches it off and the choice is remembered` (both pages), `PG-17.3 after a reload a linked file waits for a click on the status` (real editor, `useDeviceFiles`, `askFilePermissionAgain`), `PG-17.4 a linked file changed on disk is not overwritten by autosave` (real editor), `PG-11.4 the New diagram dialog says where the diagram will be saved`.
- Pattern to copy: `DraftWriter` (`storage/recovery-drafts.ts:86` to `:125`, timer and flush), the preview's `file.autosave` command, `saving-linked-files.spec.ts` (device files, stamps).

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: the autosave timer class with fake-timer unit tests, the controller and menu wiring; run the touched folders' vitest.
3. `saving-autosave.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#415] autosave for diagrams in the browser or a linked file`) with Status and Handoff, push, wait for CI.

## Done when

- PG-17.1 to PG-17.4 have passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
