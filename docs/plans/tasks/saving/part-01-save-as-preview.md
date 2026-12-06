# Part 1: Save as on the preview

## Goal

The Save as dialog (file name, the `.dbts.json` format, where: This device, Browser or Download) and the clickable save status in the top bar, built once in `apps/web/src/lib/features/diagrams/` and shown on the design preview (`/d/online-shop`) with a simulated save, as the design the owner reviews after part 3 (D3). File > Save as (Mod+Shift+S) replaces Save to file on the preview only; the real editor keeps Save to file until part 7. Other File menu items come in part 2, the other dialogs in part 3.

## Read first

- `README.md` (D3, D4, D8).
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 44 to 53 (PG-11).
- `apps/web/src/lib/features/canvas-ui/export-dialog/export-dialog.svelte` lines 174 to 245 and 430 to 456 (the look to copy).
- `apps/web/src/lib/features/shell/editor-top-bar.svelte` (whole, 116 lines).
- `apps/web/src/lib/features/design-preview/preview-editor.svelte` lines 77 to 160, 380 to 400, 580 to 600 and 636 to 671.

## Known facts

- The top bar renders the save state as a `span` with `data-testid="saved-state"` from a `savedState: string` prop (`editor-top-bar.svelte:21` to `:30`, `:66` to `:71`). The preview passes `messages.savedState(messages.sampleSavedWhen)`, "saved 2 min ago" (`preview-editor.svelte:586`); the real editor builds its text at `diagram-editor.svelte:511` to `:521`. Checked 2026-12-06 on `acba9b1`.
- The menu bar lists `file.save` then `file.saveToFile` (`menu-bar.svelte:47`, `:48`); an editor that does not register a command leaves its item out (`menu-bar.svelte:1` to `:6`). `CommandId` is a union in `commands/command-registry.ts:9` to `:63`; `EditorCommand` at `:65`.
- The preview registers `file.save` and `file.saveToFile` running `diagramCommands.save()` and `saveToFile()`, which only toast that the sample is not saved (`preview-editor.svelte:145` to `:156`, `create-diagram-commands.ts:46` to `:51`); its Mod+S and Mod+Shift+S are handled in `handleShortcut` (`preview-editor.svelte:389` to `:394`).
- The preview's history records a step with `recordStep(label)` (`preview-diagram.svelte.ts:210` to `:213`); undo and redo set `historyEvent` with a rising `sequence` (`:100`, `:141`, `:153`). `undoStack` is private.
- `describeSavedTime(savedAt, now)` gives "now", "2 minutes ago" and so on (`features/diagrams/saved-time.ts:8`); `messages.savedAgo(when)` gives "saved {when}" (`i18n/en.ts:22`). Saving messages are `messages.saving` (`en.ts:84` to `:97`).
- `FileStorage.canWriteFiles` says whether the File System Access API exists (`storage/file-storage.ts:72`).

## Code

- Approach: shared pieces render props; the preview owns a small `PreviewSaving` state class that pretends to save (nothing is written), so the owner can try every state. Part 7 puts the same dialog and status on the real editor with the real controller.
- Files:
  - `apps/web/src/lib/features/diagrams/save-places.ts` (new): types and pure functions below.
  - `apps/web/src/lib/features/diagrams/save-places.test.ts` (new).
  - `apps/web/src/lib/features/diagrams/save-as-dialog.svelte` (new).
  - `apps/web/src/lib/features/shell/editor-top-bar.svelte`: new optional prop `onSaveStatusClick?: () => void`.
  - `apps/web/src/lib/features/design-preview/preview-saving.svelte.ts` (new): class `PreviewSaving`.
  - `apps/web/src/lib/features/design-preview/preview-saving.svelte.test.ts` (new).
  - `apps/web/src/lib/features/design-preview/preview-diagram.svelte.ts`: public `changeCount = $state(0)`, raised by one in `recordStep`, `undo` and `redo`.
  - `apps/web/src/lib/features/design-preview/preview-editor.svelte`: wiring below.
  - `apps/web/src/lib/commands/command-registry.ts`: add `"file.saveAs"` to `CommandId` after `"file.saveToFile"`.
  - `apps/web/src/lib/features/shell/menu-bar.svelte`: `"file.saveAs"` after `"file.saveToFile"` in the File list (the real editor does not register it yet, so its menu is unchanged).
  - `apps/web/src/lib/i18n/en.ts`: `saveAs` and `saveStatus` blocks after `saving`; `menus.saveAs: "Save as..."`.
  - `apps/web/tests/e2e/saving-save-as-preview.spec.ts` (new).

```ts
// save-places.ts
/** Where Save as writes a diagram (PG-11.1, D4, D8 of the saving plan). */
export type SavePlace = "device" | "browser" | "download";

/** This device needs the File System Access API; Download is offered instead elsewhere (D8). */
export function savePlacesFor(canWriteFiles: boolean): SavePlace[] {
  return canWriteFiles ? ["device", "browser"] : ["browser", "download"];
}

/** The place the dialog selects: the one used last when it is offered, else the first offered. */
export function initialSavePlace(places: SavePlace[], lastPlace: SavePlace | null): SavePlace {
  return lastPlace !== null && places.includes(lastPlace) ? lastPlace : places[0];
}

/** What the save status in the top bar shows (PG-11.3). */
export type SaveStatus =
  | { kind: "never_saved" }
  | { kind: "saving"; place: SavePlace; fileName: string | null }
  | { kind: "unsaved"; place: SavePlace; fileName: string | null }
  | { kind: "saved"; place: SavePlace; fileName: string | null; savedAt: string };

/** "saved 2 minutes ago · in this browser", "unsaved changes · orders.dbts.json", "not saved yet". */
export function describeSaveStatus(status: SaveStatus, now: Date): string {
  // never_saved -> messages.saveStatus.neverSaved
  // saving      -> messages.saveStatus.saving + " · " + placeText
  // unsaved     -> messages.saveStatus.unsaved + " · " + placeText
  // saved       -> messages.savedAgo(describeSavedTime(savedAt, now)) + " · " + placeText
}

/** device: the file name; browser: "in this browser"; download: "in this browser and downloaded". */
export function describeSavePlace(place: SavePlace, fileName: string | null): string
// device with a null fileName falls back to messages.saveStatus.onThisDevice
```

```ts
// preview-saving.svelte.ts: the preview's pretend saving (D3). Nothing is written anywhere.
export class PreviewSaving {
  /** Null until the first Save as; the sample starts saved in the browser 2 minutes ago. */
  place = $state<SavePlace | null>("browser");
  fileName = $state<string | null>(null);
  savedAt = $state<string | null>(null);  // constructor: now minus 2 minutes, ISO
  hasUnsavedChanges = $state(false);
  isSaving = $state(false);
  /** The place Save as used last, selected next time (PG-11.2). */
  lastPlace = $state<SavePlace | null>(null);
  isSaveAsOpen = $state(false);
  readonly places: SavePlace[];  // savePlacesFor(canWriteFiles) from the constructor argument

  constructor(options: { canWriteFiles: boolean; now?: () => Date; saveDelayMilliseconds?: number })
  status: SaveStatus  // $derived: never_saved when place is null; saving; unsaved; saved
  noteChange(): void  // hasUnsavedChanges = true
  /** The status click and Save: saves to the place, or opens Save as when never saved. */
  async save(): Promise<SavePlace | null>  // returns the place saved to, null when Save as opened
  openSaveAs(): void
  /** Save in the dialog: place and file name become the diagram's (PG-11.2). */
  async saveAs(choice: { place: SavePlace; fileName: string }): Promise<void>
  // #pretendWrite(): isSaving true, wait saveDelayMilliseconds (default 400) so "saving..." shows,
  // then savedAt = now, hasUnsavedChanges = false, isSaving false.
  // saveAs: place = choice.place; fileName = choice.place === "browser" ? null : choice.fileName
  // with ".dbts.json" added when missing; lastPlace = choice.place; isSaveAsOpen = false.
}
```

- The dialog `save-as-dialog.svelte`, props `{ isOpen: boolean; onOpenChange: (isOpen: boolean) => void; diagramName: string; places: SavePlace[]; lastPlace: SavePlace | null; onSave: (choice: { place: SavePlace; fileName: string }) => void }`, `data-save-as-dialog`, in the export dialog's look (`Dialog.Content` with `sm:max-w-md`, header with border, body `p-4 gap-5`, footer Cancel and Save):
  1. Header: title `saveAs.title` "Save as", description `saveAs.description` "Choose a name and where this diagram is kept."
  2. "File name": a text `input` (label `saveAs.fileName`, `id="save-as-file-name"`), starting as `diagramName` each time the dialog opens; beside it a fixed `.dbts.json` suffix in `font-mono text-muted-foreground` (`data-save-as-extension`). Not shown when Browser is chosen.
  3. "Format": one disabled `select` with `saveAs.formatDiagram` "DBTableSketch diagram (.dbts.json)" (`id="save-as-format"`).
  4. "Where": the export dialog's `choiceGroup` style radio cards, legend `saveAs.where`, name `save-place`, one per offered place, label and hint from `saveAs.places[place]` and `saveAs.placeHints[place]`: device "This device" / "A file on this computer, saved again each time", browser "Browser" / "Kept in this browser's storage", download "Download" / "Kept in this browser and downloaded as a file". Selected: `initialSavePlace(places, lastPlace)` when the dialog opens.
  5. Footer: Cancel (`Dialog.Close`, outline) and Save (`saveAs.save`), disabled while the file name is blank and the place is not Browser; Enter in the name field saves.
- `editor-top-bar.svelte`: when `onSaveStatusClick` is given, the status is a `button` (same classes plus `rounded px-1 hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none`, `title={messages.saveStatus.clickToSave}` "Save now"), else the `span` as today; both keep `data-testid="saved-state"`.
- `preview-editor.svelte`: `const saving = new PreviewSaving({ canWriteFiles: storage.files.canWriteFiles })`; an `$effect` on `diagram.changeCount` calling `untrack(() => saving.noteChange())` when it is above 0; the top bar gets `savedState={describeSaveStatus(saving.status, now)}` with a `now` clock like `diagram-editor.svelte:510` and `:526` (30 s), and `onSaveStatusClick={() => void saveFromPreview()}`; `file.save` runs `saveFromPreview()`; `file.saveToFile` is replaced by `{ id: "file.saveAs", label: labels.saveAs, shortcut: "Mod+Shift+S", run: () => saving.openSaveAs() }`; `handleShortcut`'s Mod+Shift+S calls `saving.openSaveAs()`; render `<SaveAsDialog>` after `<ImportDialog>` with `isOpen={saving.isSaveAsOpen}`, `places={saving.places}`, `lastPlace={saving.lastPlace}`, `onSave={(choice) => void saveAsFromPreview(choice)}`.
  - `saveFromPreview()`: `const place = await saving.save()`; when a place, toast the real wording: browser `messages.saving.savedInBrowser`, device `messages.saving.savedToFile(saving.fileName)`, download `messages.saving.downloaded(saving.fileName)`. `saveAsFromPreview(choice)` does the same after `saving.saveAs(choice)`.
- Messages: `saveAs: { title, description, fileName: "File name", format: "Format", formatDiagram, where: "Where", places: { device, browser, download }, placeHints: { device, browser, download }, cancel: "Cancel", save: "Save" }`, `saveStatus: { neverSaved: "not saved yet", saving: "saving...", unsaved: "unsaved changes", inBrowser: "in this browser", inBrowserAndDownloaded: "in this browser and downloaded", onThisDevice: "on this device", clickToSave: "Save now" }`.
- Test titles: unit `PG-11.1 This device and Browser are offered with the File System Access API, Browser and Download without it`, `PG-11.2 the dialog selects the place used last when it is offered`, `PG-11.3 the status says unsaved or saved and where`, `the preview's Save opens Save as when it was never saved`, `the preview's Save as moves the save place and remembers it`; e2e (preview only; part 7 runs them on both pages) `PG-11.1 File > Save as and Mod+Shift+S open the Save as dialog with the diagram's name`, `PG-11.1 without the File System Access API Download replaces This device`, `PG-11.2 the place used last is selected the next time`, `PG-11.3 an edit shows unsaved changes and a click on the status saves`, `axe finds no accessibility violations in the Save as dialog in light and dark`.
- Pattern to copy: `canvas-ui/import-dialog/import-dialog.svelte:1` to `:30` (props and messages), `tests/e2e/import-design-preview.spec.ts` (menu, keyboard and axe steps), `tests/e2e/diagram-files.ts:33` (a page without the File System Access API).

## Steps

1. `git pull` on `feat/saving`.
2. `save-places.ts` and its tests, the messages; run `cd apps/web && bunx --bun vitest run src/lib/features/diagrams`.
3. `PreviewSaving`, `changeCount` and their tests; run `bunx --bun vitest run src/lib/features/design-preview`.
4. `save-as-dialog.svelte`, the top bar prop, the command id, the menu list and the preview wiring.
5. `saving-save-as-preview.spec.ts` with the tests named in Code; `bun run check`.
6. Add a CHANGELOG line only if the real editor changed (it should not). Commit (`feat:[#409] the Save as dialog and the clickable save status on the design preview`) with Status and Handoff, push, wait for CI.

## Done when

- On `/d/online-shop`, File > Save as and Mod+Shift+S open the dialog, saving changes the status's place and time, an edit shows unsaved changes and a click on the status saves; the unit and e2e tests pass in CI, and every other check passes (the real editor's tests unchanged).
- Handoff lists each state of the dialog and status and how to reach it on `/d/online-shop`, for the owner's review after part 3.

## Review before ending

- Handoff names the `save-places.ts` API and the top bar prop as built, for part 7.
- Tick this part in README Status and rewrite README Handoff.
