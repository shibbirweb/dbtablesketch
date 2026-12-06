# Part 3: Dialogs on the preview

## Goal

The remaining new dialogs on the preview as the design (D3, D5, D6): the first-visit question (This device, Browser or Decide later, with "Don't ask again"), the Preferences dialog (where new diagrams are saved, ask on first visit, autosave), the file changed on disk question (Overwrite, Open the file's version, Cancel) and the Make a copy dialog (a new diagram, or add into a saved diagram with Keep both or Override for name clashes). Then the plan pauses: the adviser shows the owner parts 1 to 3 on `/d/online-shop` and records the answer as a Decision before part 4.

## Read first

- `README.md` (D3, D5, D6) and Handoff from parts 1 and 2.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 8 to 13 (DM-04), 39 (PG-09.7) and 53 (PG-11.4).
- `apps/web/src/lib/features/canvas-ui/import-dialog/import-dialog.svelte`, its Name clashes section (search `conflictsStep`).
- The files parts 1 and 2's Handoff names.

## Known facts

- The import dialog's clash choice is two radio cards, Keep both and Override existing, with `ImportConflictChoice` `"keep_both" | "override"` (`canvas-ui/import-dialog/import-source.ts:10`). Checked 2026-12-06 on `acba9b1`.
- Make a copy (DM-04.1) is `features/diagrams/make-diagram-copy.ts`, run from `create-diagram-commands.ts:101`; the preview registers `file.makeCopy` but `canMakeCopy` is false there.
- Parts 1 and 2 (`73a8960`): `PreviewSaving` (`design-preview/preview-saving.svelte.ts`) has `place`, `fileName`, `isLinked`, `isAutosaveOn`, `save()`, `saveAs()`, `unlinkFile()`, `toggleAutosave()`; `preview-editor.svelte` has `saveFromPreview()`, `whenSaved(openHere, openInNewWindow)` and registers the File commands; `saved-diagrams-dialog.svelte` exports `SavedDiagramChoice` (`DiagramSummary & { linkedFileName }`) from its module script; `open-with-unsaved-changes-dialog.svelte` is the look to copy for small questions.
- The import dialog's clash cards are at `import-dialog.svelte:279` to `:299`. `makeDiagramCopy` copies through `clipboard.copy` and `objects.paste` into a new diagram (`features/diagrams/make-diagram-copy.ts:24` to `:68`).
- Remembered settings use `localStorage` with keys named `dbtablesketch.<thing>` (`state/layout-state.svelte.ts:43`, `:48`, `:291`).
- Playwright's config (`apps/web/playwright.config.ts`) and `playwright.performance.config.ts` set `use` for every test; `use.storageState` accepts an object `{ cookies: [], origins: [{ origin, localStorage: [{ name, value }] }] }`, so a stored first-visit answer can reach every test without touching each spec.
- The canvas's first-run tips are remembered in this browser (`state/layout-state.svelte.ts:74`); e2e tests that must not see a first-visit dialog need a way to skip it (a stored answer set with `page.addInitScript`).

## Code

- Approach: one real class, `SavingPreferences`, keeps the answers in this browser; parts 8 and 9 use it on the real app. Four dialogs render props. The preview shows them with pretend actions; two states that cannot happen on their own on the preview are reached with a query parameter, `?show=first-visit` and `?show=file-changed`, read once when the preview opens.
- Files:
  - `apps/web/src/lib/features/diagrams/saving-preferences.svelte.ts` (new) and `saving-preferences.svelte.test.ts` (new).
  - `apps/web/src/lib/features/diagrams/first-visit-dialog.svelte` (new).
  - `apps/web/src/lib/features/diagrams/preferences-dialog.svelte` (new).
  - `apps/web/src/lib/features/diagrams/file-changed-dialog.svelte` (new).
  - `apps/web/src/lib/features/diagrams/make-copy-dialog.svelte` (new).
  - `apps/web/src/lib/commands/command-registry.ts`: `CommandId` gains `"file.preferences"`; `menu-bar.svelte`'s File list puts it after `"file.settings"`.
  - `apps/web/src/lib/features/design-preview/preview-saving.svelte.ts` and its test: the file changed simulation (below).
  - `apps/web/src/lib/features/design-preview/preview-editor.svelte`: wiring (below).
  - `apps/web/src/lib/i18n/en.ts`: blocks `firstVisit`, `preferences`, `fileChanged`, `makeCopyDialog`; `menus.preferences: "Preferences..."`.
  - `apps/web/tests/e2e/first-visit-answered.ts` (new): `export const firstVisitAnswered` with the storage entry, and `export function answeredStorageState(origin: string)` returning the `storageState` object.
  - `apps/web/playwright.config.ts` and `playwright.performance.config.ts`: `use.storageState: answeredStorageState(\`http://localhost:${port}\`)`, so no existing test meets the question.
  - `apps/web/tests/e2e/saving-dialogs-preview.spec.ts` (new); its first-visit tests start with `test.use({ storageState: { cookies: [], origins: [] } })` in their own `test.describe`.

```ts
// saving-preferences.svelte.ts: where new diagrams are saved and autosave (PG-11.4, PG-17.2, D5, D6)
export type NewDiagramPlace = "device" | "browser" | "later";
export const savingPreferencesStorageKey = "dbtablesketch.saving-preferences";
type StoredPreferences = { newDiagramPlace: NewDiagramPlace | null; isFirstVisitQuestionOn: boolean; isAutosaveOn: boolean };
const defaults: StoredPreferences = { newDiagramPlace: null, isFirstVisitQuestionOn: true, isAutosaveOn: true };

export class SavingPreferences {
  newDiagramPlace = $state<NewDiagramPlace | null>(null);
  isFirstVisitQuestionOn = $state(true);
  isAutosaveOn = $state(true);
  constructor(storage: Pick<Storage, "getItem" | "setItem"> | null = globalThis.localStorage ?? null)
  // reads the key once; bad JSON or missing fields fall back to the defaults field by field
  /** The question shows while no place is chosen (Decide later chooses none) and it is on. */
  get shouldAskOnFirstVisit(): boolean  // newDiagramPlace === null && isFirstVisitQuestionOn
  answerFirstVisit(answer: { place: NewDiagramPlace; isQuestionOff: boolean }): void
  // "later" leaves newDiagramPlace null (asked again next visit unless turned off); saves
  update(changes: Partial<StoredPreferences>): void  // sets the fields, then #write()
  #write(): void  // JSON to the key; a storage error is ignored (private windows)
}
export function newDiagramPlaceChoices(canWriteFiles: boolean): NewDiagramPlace[]
// canWriteFiles ? ["device", "browser", "later"] : ["browser", "later"]
```

- `first-visit-dialog.svelte`, props `{ isOpen: boolean; canWriteFiles: boolean; onAnswer: (answer: { place: NewDiagramPlace; isQuestionOff: boolean }) => void }`, `data-first-visit-dialog`, `sm:max-w-md`, no close button and Escape means Decide later. Title "Where should new diagrams be saved?", description "You can change this any time in Preferences." Radio cards (export dialog `choiceGroup` look, name `first-visit-place`) for This device ("A file on this computer; Save writes it") and Browser ("This browser's storage"), This device only with `canWriteFiles`, the first offered selected. A checkbox "Don't ask again" (off). Footer: "Decide later" (outline: `onAnswer({ place: "later", isQuestionOff })`) and "Save choice" (`onAnswer({ place: selected, isQuestionOff })`).
- `preferences-dialog.svelte`, props `{ isOpen: boolean; onOpenChange: (isOpen: boolean) => void; preferences: SavingPreferences; canWriteFiles: boolean }`, `data-preferences-dialog`. Title "Preferences", description "Saved in this browser." Section heading "Saving" with: a `select` labelled "New diagrams are saved" over `newDiagramPlaceChoices(canWriteFiles)` (labels "On this device", "In this browser", "Decide each time"; `null` shows as "Decide each time"); a checkbox "Ask where new diagrams are saved when the app opens"; a checkbox "Autosave diagrams in the browser or a linked file". Each change calls `preferences.update(...)` at once (no Save button); footer "Done" closes.
- `file-changed-dialog.svelte`, props `{ isOpen: boolean; fileName: string; onOverwrite: () => void; onOpenFileVersion: () => void; onCancel: () => void }`, `data-file-changed-dialog`, in `open-with-unsaved-changes-dialog.svelte`'s look. Title "The file changed on disk", description `${fileName} was changed outside DBTableSketch since it was last opened or saved here. Saving now would replace those changes.`; footer: Cancel (outline), Open the file's version (outline), Overwrite (`variant="destructive"`).
- `make-copy-dialog.svelte`, props `{ isOpen: boolean; onOpenChange: (isOpen: boolean) => void; diagramName: string; diagrams: SavedDiagramChoice[]; currentDiagramId: string; onMakeCopy: (choice: MakeCopyChoice) => void }` with `export type MakeCopyChoice = { target: "new" } | { target: "existing"; diagramId: string; onConflict: ImportConflictChoice }` in a module script. `data-make-copy-dialog`, `sm:max-w-lg`. Title "Make a copy", description `Copy the tables, groups and notes of "${diagramName}".` Two radio cards (name `copy-target`): "A new diagram" ("Named Copy of ...", selected) and "Add to a saved diagram" ("Its tables stay; these are added"), the second disabled when no other diagram is saved. With the second: a `select` labelled "Diagram" over the saved diagrams except the current one (name and table count), then "When a table name is already used" with the import dialog's Keep both and Override existing cards (copy `import-dialog.svelte:279` to `:299`, name `copy-conflict`, Keep both selected). Footer: Cancel and "Make a copy".
- Preview wiring in `preview-editor.svelte`:
  - `const preferences = new SavingPreferences()`; `const shownOnOpen = page.url.searchParams.get("show")` (from `$app/state`) read once.
  - First visit: `isFirstVisitOpen = $state(preferences.shouldAskOnFirstVisit || shownOnOpen === "first-visit")`; `onAnswer` calls `preferences.answerFirstVisit(answer)`, closes, and with `place === "later"` sets `saving.place = null` and `saving.fileName = null` (the pretend diagram becomes never saved, so "not saved yet" and Save opening Save as can be reviewed).
  - `file.preferences`: `run: () => (isPreferencesOpen = true)`; the dialog's autosave checkbox also sets `saving.isAutosaveOn` (an `$effect` copying `preferences.isAutosaveOn` into `saving.isAutosaveOn`, and `file.autosave`'s `run` calling `preferences.update({ isAutosaveOn: !preferences.isAutosaveOn })`), so the menu and Preferences agree.
  - File changed: `PreviewSaving` gets option `isFileChangedOnDisk: boolean` (from `shownOnOpen === "file-changed"`) and state `isFileChangedOpen`; `save()` on a linked diagram with the flag set opens the question instead of writing and returns null; `overwriteChangedFile()` closes it, clears the flag and does the pretend write; `openFileVersion()` closes it, clears the flag and unsaved changes; `cancelFileChanged()` closes it. The editor toasts `messages.saving.savedToFile(name)` after Overwrite and `messages.fileChanged.opened(name)` ("Opened the version of ${name} on disk") after Open the file's version.
  - Make a copy: `file.makeCopy` gets `isAvailable: () => true` and `run` loads `storage.diagrams.list()` into the dialog's `diagrams` (as part 2's Browser dialog does) and opens it; `onMakeCopy` closes it and toasts `messages.makeCopy.made` for a new diagram or `messages.makeCopyDialog.addedTo(name)` ("Added to ${name}") for an existing one; nothing is written (pretend).
- Messages: `firstVisit: { title, description, places: { device, browser }, placeHints: { device, browser }, dontAskAgain, decideLater: "Decide later", saveChoice: "Save choice" }`, `preferences: { title, description, savingHeading: "Saving", newDiagramPlace: "New diagrams are saved", newDiagramPlaces: { device: "On this device", browser: "In this browser", later: "Decide each time" }, askOnFirstVisit, autosave, done: "Done" }`, `fileChanged: { title, description: (fileName) => ..., cancel, openFileVersion: "Open the file's version", overwrite: "Overwrite", opened: (fileName) => ... }`, `makeCopyDialog: { title, description: (diagramName) => ..., newDiagram, newDiagramHint, existingDiagram, existingDiagramHint, diagram: "Diagram", conflicts: "When a table name is already used", cancel, makeCopy: "Make a copy", addedTo: (diagramName) => ... }`.
- Test titles: unit `PG-11.4 the question shows until a place is chosen or it is turned off`, `PG-11.4 Decide later asks again on the next visit`, `PG-11.4 the answers are remembered in this browser`, `PG-17.2 autosave is on by default and remembered`, `the preview's Save on a changed linked file asks first`; e2e (preview only; parts 6, 8 and 12 run them on the real editor) `PG-11.4 the first visit asks where new diagrams are saved and remembers the answer`, `PG-11.4 Decide later leaves the diagram not saved yet`, `PG-11.4 Preferences changes the answer and turns the question off`, `PG-09.7 a changed linked file asks Overwrite, Open the file's version or Cancel`, `DM-04.2 Make a copy offers a new diagram or a saved one with name clash choices`, `axe finds no accessibility violations in the four saving dialogs in light and dark`.
- Pattern to copy: `open-with-unsaved-changes-dialog.svelte` (small questions), `save-as-dialog.svelte` (radio cards), `layout-state.svelte.ts:43` to `:60` and `:285` to `:295` (reading and writing `localStorage`), `saved-diagrams-dialog.svelte` (list loading on the preview).
- Before relying on the global `storageState`, `grep -rn "localStorage.clear\|storageState" apps/web/tests` and make sure no test wipes the answer; a test that does sets it again.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: the four dialogs as shared components, the preview wiring and messages, with unit tests; run the touched folders' vitest.
3. Make every existing e2e test that opens the preview skip the first-visit question (the Code section names the helper); `saving-dialogs-preview.spec.ts` with the Code section's tests; `bun run check`.
4. Commit (`feat:[#409] the first-visit question, Preferences, the changed file question and the Make a copy dialog on the design preview`) with Status and Handoff, push, wait for CI.

## Done when

- On `/d/online-shop` each dialog opens as the Goal lists, the e2e tests pass in CI and every other check passes.
- Handoff has a short review list for the owner: every new dialog, item and status from parts 1 to 3, with the steps to reach each on `/d/online-shop`.

## Review before ending

- Tick this part in README Status and rewrite README Handoff; Left says the plan pauses for the owner's review (D3).
