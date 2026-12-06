# Part 2: File menu on the preview

## Goal

The preview's File menu gets this plan's items as the design (D3, D7): Open becomes a submenu with This device... (Mod+O) and Browser..., a dialog listing the diagrams saved in this browser; with unsaved changes, opening asks This window (Save, Don't save or Cancel first) or New window; a linked diagram shows its file name at the top of the File menu and offers Unlink file; an Autosave item with a check mark. All simulated with part 1's `PreviewSaving`. The real editor's menu stays as it is (parts 6, 9 and 10 bring these items there).

## Read first

- `README.md` (D3, D7) and Handoff from part 1.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 37 to 42 (PG-09.5 to PG-09.10) and 55 to 64 (PG-17).
- `apps/web/src/lib/features/shell/menu-bar.svelte` (whole, about 230 lines).
- The files part 1's Handoff names.

## Known facts

- The menu bar builds File, Edit, View and Help from `menuCommandIds` (`menu-bar.svelte:38`) and already has one submenu, Export (`menu-bar.svelte:87` to `:117` in the item loop), and a Theme submenu with radio items. Checked 2026-12-06 on `acba9b1`.
- The diagram list's cards show name, dialect, tables and saved time (`features/diagrams/saved-diagram-card.svelte`); `describeSavedTime` is in `features/diagrams/saved-time.ts:8`.
- The leave dialog (Save, Don't save, Cancel) is `features/diagrams/leave-without-saving-dialog.svelte` (PG-08.7).

- Part 1 (`e76c983`): the preview's `PreviewSaving` is `features/design-preview/preview-saving.svelte.ts` (fields `place`, `fileName`, `savedAt`, `hasUnsavedChanges`, `isSaving`, `lastPlace`, `isSaveAsOpen`, `places`; `noteChange()`, `save()`, `openSaveAs()`, `saveAs(choice)`; option `now: () => string`); it is made at `preview-editor.svelte:114`, `noteChange` runs from an `$effect` at `:117`, `saveFromPreview()` at `:139`, `file.open` registered at `:181`, the top bar at `:633`, `<SaveAsDialog>` at `:714`.
- Toggles in the View menu swap their label (`editor-commands.ts:399` to `:403`, `:447` to `:453`); the shared UI has a `DropdownMenu.CheckboxItem` (`packages/ui/src/lib/components/ui/dropdown-menu/dropdown-menu-checkbox-item.svelte`) and `DropdownMenu.Label`, not used by the menu bar yet.
- `menuItems()` turns registered ids into items and special-cases `file.export` into `"exportSubmenu"` (`menu-bar.svelte:99` to `:126`); items render at `:150` to `:185`.
- e2e: `saveDiagramsInBrowser(page, summaries)` and `savedDocumentText(id, name)` put diagrams into browser storage (`tests/e2e/browser-storage.ts:20`, `:31`); `minutesAgo(n)` gives a saved time.

## Code

- Approach: the menu bar learns three things any editor can use: an Open submenu when `file.openFromBrowser` is registered, a check mark for a command with `isChecked`, and a linked file heading. The preview registers the new commands on part 1's `PreviewSaving`; the real editor registers none of them yet, so its menu does not change.
- Files:
  - `apps/web/src/lib/commands/command-registry.ts`: `CommandId` gains `"file.openFromBrowser"`, `"file.linkedFile"`, `"file.unlinkFile"`, `"file.autosave"`; `EditorCommand` gains `/** Shown with a check mark in menus (Autosave). */ isChecked?: () => boolean;`.
  - `apps/web/src/lib/features/shell/menu-bar.svelte`: the File list becomes `["file.linkedFile", "|", "file.new", "file.open", "|", "file.import", "file.export", "|", "file.save", "file.saveToFile", "file.saveAs", "file.autosave", "file.unlinkFile", "file.makeCopy", "|", "file.settings", "file.close"]`. `MenuItem` gains `"openSubmenu"`, `{ kind: "heading"; label: string }` and an `isChecked?: boolean` on command items. In `menuItems()`: `file.linkedFile` pushes a heading only when its `isAvailable()` is true (label from the command); `file.open` pushes `"openSubmenu"` when `commands.find("file.openFromBrowser")` exists, else the plain item as today; `file.openFromBrowser` itself is skipped in the loop. Rendering: the heading is `<DropdownMenu.Label class="truncate font-mono text-xs font-normal text-muted-foreground" data-linked-file>`; `"openSubmenu"` is a `DropdownMenu.Sub` like Export's (same narrow-screen `side`) with `menuLabels.open` as trigger and two items, `file.open`'s and `file.openFromBrowser`'s, with their shortcuts and availability; a command item with `isChecked !== undefined` renders `<DropdownMenu.CheckboxItem checked={item.isChecked} onCheckedChange={() => item.run?.()}>` with its label and shortcut.
  - `apps/web/src/lib/features/diagrams/saved-diagrams-dialog.svelte` (new): File > Open > Browser... (D7).
  - `apps/web/src/lib/features/diagrams/open-with-unsaved-changes-dialog.svelte` (new): the this window or new window question.
  - `apps/web/src/lib/features/design-preview/preview-saving.svelte.ts`: autosave and unlink (below), tests in `preview-saving.svelte.test.ts`.
  - `apps/web/src/lib/features/design-preview/preview-editor.svelte`: wiring (below).
  - `apps/web/src/lib/i18n/en.ts`: `menus.openFromDevice: "This device..."`, `menus.openFromBrowser: "Browser..."`, `menus.linkedFile: (fileName) => \`Linked to ${fileName}\``, `menus.unlinkFile: "Unlink file"`, `menus.autosave: "Autosave"`; blocks `savedDiagramsDialog` and `openChoice`; `saving.unlinked: (fileName) => \`${fileName} is no longer saved to. The file stays on this device.\``.
  - `apps/web/tests/e2e/saving-save-as-preview.spec.ts`: the test `PG-11.3 an edit shows unsaved changes and a click on the status saves` first turns File > Autosave off (autosave would save after a second).
  - `apps/web/tests/e2e/saving-file-menu-preview.spec.ts` (new).

```ts
// preview-saving.svelte.ts, added
/** Autosave (PG-17.2): on by default; the preview does not remember it. */
isAutosaveOn = $state(true);
isLinked = $derived(this.place === "device" && this.fileName !== null);
// option autosaveDelayMilliseconds (default 1000)
noteChange(): void {
  this.hasUnsavedChanges = true;
  // with autosave on and a place that is not null: restart a timer; when it fires and there are
  // still unsaved changes and nothing is saving, run the same pretend write as save()
}
toggleAutosave(): void            // flips isAutosaveOn; turning it off clears the timer
unlinkFile(): string | null       // place "device" -> "browser", fileName -> null; returns the old name
```

- `saved-diagrams-dialog.svelte`, props `{ isOpen: boolean; onOpenChange: (isOpen: boolean) => void; diagrams: SavedDiagramChoice[]; now: Date; currentDiagramId: string; onOpen: (diagramId: string) => void }` with `export type SavedDiagramChoice = DiagramSummary & { linkedFileName: string | null }` in a `<script module>`. `data-saved-diagrams-dialog`, `sm:max-w-lg`. Header: title "Open from this browser", description "Diagrams saved in this browser, the most recently saved first." Body: a `ul` (`max-h-80 overflow-y-auto`, `role="listbox"` not needed: plain list) of rows, each a full-width `button` (`data-saved-diagram-choice={diagram.id}`) showing the name (`font-medium`), then in `font-mono text-xs text-muted-foreground` the table count, `messages.savedAgo(describeSavedTime(...))` and, when linked, the file name; the dialect badge as on `saved-diagram-card.svelte:53` to `:55`. The current diagram's row is disabled with "(open)". Clicking a row calls `onOpen(id)`. Empty list: "No diagrams are saved in this browser yet." Footer: Cancel.
- `open-with-unsaved-changes-dialog.svelte`, props `{ isOpen: boolean; diagramName: string; canSave: boolean; onCancel: () => void; onOpenInNewWindow: () => void; onDiscardAndOpen: () => void; onSaveAndOpen: () => void }`, in `leave-without-saving-dialog.svelte`'s look. Title "Open in this window?", description `"${diagramName}" has unsaved changes. Open the other diagram in a new window, or save or discard the changes first.`; footer buttons in order: Cancel (outline), Don't save (outline), New window (secondary), Save and open (default, disabled unless `canSave`).
- Preview wiring in `preview-editor.svelte`:
  - `file.open`: label `labels.openFromDevice`, Mod+O, `run: () => void openFromDevice()`; `file.openFromBrowser`: `run: () => void openFromBrowser()`; `file.linkedFile`: `label` getter `labels.linkedFile(saving.fileName ?? "")`, `isAvailable: () => saving.isLinked`; `file.unlinkFile`: `isAvailable: () => saving.isLinked`, `run` toasts `messages.saving.unlinked(name)` with the name `unlinkFile()` returns; `file.autosave`: `isChecked: () => saving.isAutosaveOn`, `run: () => saving.toggleAutosave()`.
  - `openFromBrowser()`: `savedDiagrams = (await storage.diagrams.list()).map((summary) => ({ ...summary, linkedFileName: null }))`, then open the dialog. Choosing a row: `whenSaved(() => goto(resolve("/d/[id]", { id })), () => window.open(resolve("/d/[id]", { id }), "_blank"))`.
  - `openFromDevice()`: `whenSaved(() => diagramCommands.open(), () => toast(messages.openChoice.newWindowLater))` (a file in a new window comes with part 10).
  - `whenSaved(openHere, openInNewWindow)`: without `saving.hasUnsavedChanges` runs `openHere()` at once; else shows the question and keeps both functions; Save and open runs `saveFromPreview()` then `openHere()`; Don't save runs `openHere()`; New window runs `openInNewWindow()`; Cancel closes.
  - `handleShortcut`'s Mod+O calls `openFromDevice()`.
- Messages: `savedDiagramsDialog: { title, description, empty, isOpenNow: "(open)", cancel: "Cancel" }`, `openChoice: { title: "Open in this window?", description: (diagramName) => ..., cancel: "Cancel", discard: "Don't save", newWindow: "New window", saveAndOpen: "Save and open", newWindowLater: "Opening a file in a new window comes with the editor." }`.
- Test titles (unit, in `preview-saving.svelte.test.ts`, fake timers): `PG-17.1 the preview autosaves a second after the last change`, `PG-17.2 turning autosave off leaves the changes unsaved`, `PG-09.8 Unlink file keeps the diagram in the browser`. e2e (preview only; parts 6, 9 and 10 run them on both pages): `PG-09.10 File > Open offers This device and Browser`, `PG-09.10 Browser lists the diagrams saved in this browser and opens one`, `PG-09.10 with unsaved changes opening asks this window or a new window`, `PG-09.8 a linked diagram shows its file name in the File menu and Unlink file removes it`, `PG-17.2 File > Autosave shows a check mark and switches off`, `axe finds no accessibility violations in the saved diagrams dialog and the open question in light and dark`.
- Pattern to copy: the Export submenu (`menu-bar.svelte:150` to `:180`), the Theme radio items (`:190` to `:205`) for the `CheckboxItem`, `leave-without-saving-dialog.svelte` (the question), `tests/e2e/diagram-list.spec.ts:25` to `:50` (stored diagrams in a test).

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: menu item kinds, command ids, the saved diagrams dialog, the open-window question, the preview wiring and messages, with unit tests; run the touched folders' vitest.
3. `saving-file-menu-preview.spec.ts` with the Code section's tests; `bun run check`.
4. Commit (`feat:[#248] the File menu's open choices, linked file name, Unlink file and Autosave on the design preview`) with Status and Handoff, push, wait for CI.

## Done when

- On `/d/online-shop` every item in the Goal works as simulated, the e2e tests pass in CI and every other check passes; the real editor's menu is unchanged.
- Handoff lists each new item and dialog and how to reach it on `/d/online-shop`.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
