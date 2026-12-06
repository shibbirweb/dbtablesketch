# Part 3b: Linked folder on the preview

## Goal

The owner asked to see where a linked file is (D9): on the preview, Save as > This device asks for a folder with the browser's folder window, then the top bar shows a folder icon and `Projects/orders.dbts.json` next to the diagram name, with a tooltip saying Save writes that file; the File menu heading says the same; a name already in the folder asks Replace or Cancel first. A file opened from the computer would show only its file name with a file icon (D10); the preview shows that state only through its query parameter. Nothing is written. Then the plan pauses again for the owner.

## Read first

- `README.md` (D3, D9, D10) and Handoff from part 3.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 40 (PG-09.8, reworded for D9).
- `apps/web/src/lib/features/shell/editor-top-bar.svelte` lines 1 to 90.
- `apps/web/src/lib/features/diagrams/save-places.ts` (whole, about 70 lines).
- `apps/web/src/lib/features/design-preview/preview-saving.svelte.ts` lines 1 to 40 and 60 to 180.

## Known facts

- Checked 2026-12-06 on `1334480`: the top bar shows the title (`editor-top-bar.svelte:67`) and then the status as a button when `onSaveStatusClick` is given (`:68` to `:85`); the logo's tooltip uses `Tooltip.Provider`, `Tooltip.Root`, `Tooltip.Trigger` with a `child` snippet and `Tooltip.Content` with `portalProps={{ disabled: true }}` (`:40` to `:60`).
- `describeSaveStatus` adds ` · ` and `describeSavePlace(place, fileName)` to every status but `never_saved` (`save-places.ts:31` to `:46`); `describeSavePlace` returns the file name for `device` (`:49` to `:58`).
- `PreviewSaving` has `place`, `fileName` (`preview-saving.svelte.ts:19`), `isLinked` (`:70`, `place === "device" && fileName !== null`), `unlinkFile()` (`:107`) and `saveAs(choice)` (`:163`, sets `fileName` with `diagramFileName`). The preview's File menu heading is the command `file.linkedFile` with label `messages.menus.linkedFile(fileName)` (`en.ts:275`).
- Messages: `saveAs.placeHints.device` is "A file on this computer, saved again each time" (`en.ts:113`); `firstVisit.placeHints.device` "A file on this computer; Save writes it" (`en.ts:213`).
- Chromium has `window.showDirectoryPicker({ id, mode: "readwrite" })` returning a `FileSystemDirectoryHandle` (`name`, `getFileHandle(name, { create })`, which throws a `NotFoundError` DOMException for a missing file without `create`); a cancelled window rejects with an `AbortError` (`isPickerCancelled`, `storage/file-storage.ts`). Firefox and Safari have no folder window, and This device is not offered there already (D8).

## Code

- Approach: the folder name comes from the real folder window, so the owner sees their own folder; the preview only asks whether the name exists and never writes. The top bar takes a small `linkedFile` value and renders a new badge; the status text leaves out the place when the badge shows it.
- Files:
  - `apps/web/src/lib/features/diagrams/save-places.ts`: add `export type LinkedFile = { folderName: string | null; fileName: string };` and `export function linkedFilePath(linkedFile: LinkedFile): string` (`${folderName}/${fileName}`, or the file name alone when `folderName` is null). `describeSaveStatus(status, now)`: for `place === "device"` with a file name, no ` · ` place text at all ("saved now", "unsaved changes", "saving..."), since the badge shows it; device without a file name keeps " · on this device". Tests in `save-places.test.ts`.
  - `apps/web/src/lib/features/diagrams/linked-file-badge.svelte` (new): props `{ linkedFile: LinkedFile }`. A `span` (`data-testid="linked-file"`, `flex min-w-0 items-center gap-1 font-mono text-xs text-muted-foreground`) with `FolderIcon` (`@lucide/svelte/icons/folder`) when `folderName` is set, else `FileIcon` (`@lucide/svelte/icons/file`), `size-3.5 shrink-0`, `aria-hidden`, then the path in a `truncate` span; wrapped in the top bar's tooltip pattern (trigger is a `span` with `tabindex="0"` so keyboard users reach it, `focus-visible:ring-3 focus-visible:ring-ring/40 rounded`). Tooltip text: `messages.linkedFile.inFolder(fileName, folderName)` "Save writes orders.dbts.json in the folder Projects on this computer. Browsers do not show the folder's full path." or `messages.linkedFile.fileOnly(fileName)` "Save writes orders.dbts.json on this computer. Browsers do not show where an opened file is; Save as > This device puts it in a folder you choose." `aria-label` on the trigger: `messages.linkedFile.label(path)` "Linked file: Projects/orders.dbts.json".
  - `apps/web/src/lib/features/shell/editor-top-bar.svelte`: optional prop `linkedFile?: LinkedFile | null`; when set, render `<LinkedFileBadge {linkedFile} />` between the title and the status, shown from `md` up (`hidden md:flex` on a wrapper, `max-w-64`).
  - `apps/web/src/lib/features/diagrams/replace-file-dialog.svelte` (new): props `{ isOpen: boolean; fileName: string; folderName: string; onReplace: () => void; onCancel: () => void }`, `data-replace-file-dialog`, in `open-with-unsaved-changes-dialog.svelte`'s look. Title `Replace ${fileName}?`, description `A file with this name is already in ${folderName}. Replacing it writes this diagram over it.`; footer Cancel (outline) and Replace (default style, as part 3 did for Overwrite).
  - `apps/web/src/lib/features/design-preview/preview-saving.svelte.ts`: `folderName = $state<string | null>(null)`; `linkedFile = $derived(this.isLinked ? { folderName: this.folderName, fileName: this.fileName } : null)`; constructor option `chooseFolder?: () => Promise<PreviewFolder | null>` with `export type PreviewFolder = { name: string; hasFile: (fileName: string) => Promise<boolean> }`; state `replaceQuestion = $state<{ fileName: string; folderName: string } | null>(null)`. `saveAs(choice)` for `device`: `const folder = await chooseFolder()`; null (cancelled) returns `"cancelled"` and leaves everything as it was, the Save as dialog still open; when `await folder.hasFile(name)` is true, set `replaceQuestion` and keep the choice in a private field, returning `"asking"`; else finish as today plus `folderName = folder.name`, returning `"saved"`. `replaceFile()` finishes the kept choice; `cancelReplace()` clears the question and leaves the Save as dialog open. `unlinkFile()` also clears `folderName`. The return type of `saveAs` becomes `Promise<"saved" | "asking" | "cancelled">` (update the editor's caller so it toasts only on `"saved"`, and after `replaceFile()`).
  - `apps/web/src/lib/features/design-preview/preview-folder.ts` (new): `export async function choosePreviewFolder(): Promise<PreviewFolder | null>`: `showDirectoryPicker` from `globalThis` (typed like `FileSystemAccess` in `file-storage.ts`), called with `{ id: "dbtablesketch-save", mode: "readwrite" }`; an `AbortError` (`isPickerCancelled`) returns null; `hasFile` calls `getFileHandle(fileName)` and returns false on `NotFoundError`, true when it resolves. It never creates or writes.
  - `apps/web/src/lib/features/design-preview/preview-editor.svelte`: pass `chooseFolder: choosePreviewFolder` to `PreviewSaving`; `linkedFile={saving.linkedFile}` to the top bar; `file.linkedFile`'s label becomes `labels.linkedFile(linkedFilePath(saving.linkedFile))`; render `<ReplaceFileDialog>` from `saving.replaceQuestion`; `?show=opened-file` (read with the other `show` values) starts the preview linked to `orders.dbts.json` with no folder (`place = "device"`, `fileName = "orders.dbts.json"`, `folderName = null`), to review D10's look.
  - `apps/web/src/lib/i18n/en.ts`: `saveAs.placeHints.device: "You pick a folder next; Save writes the file there each time"`, `firstVisit.placeHints.device: "A folder on this computer; Save writes the file there"`, a `linkedFile` block (`label`, `inFolder`, `fileOnly`), a `replaceFile` block (`title`, `description`, `cancel`, `replace`).
  - `apps/web/tests/e2e/saving-linked-folder-preview.spec.ts` (new), with a helper `fakeFolderWindow(page, { folderName, existingFileNames })` in the spec that sets `window.showDirectoryPicker` with `page.addInitScript` to resolve a fake handle (`name`, `kind: "directory"`, `getFileHandle(name)` resolving for the listed names and rejecting with `new DOMException("", "NotFoundError")` otherwise); a cancelled window rejects with `new DOMException("", "AbortError")`.
- Update part 1's and part 2's e2e tests that read the status after Save as to This device (they expected " · <name>.dbts.json"): the status is now "saved now" and the name is in `getByTestId("linked-file")`. They also need `fakeFolderWindow`, since Save as > This device now opens the folder window.
- Test titles: unit `PG-09.8 a linked file's path is its folder and file name, or the file name alone`, `PG-11.3 the status leaves out the place while the top bar shows the linked file`, `the preview's Save as to This device keeps the chosen folder's name`, `the preview asks before replacing a file already in the folder`, `a cancelled folder window leaves the diagram as it was`; e2e (preview only; part 7 runs them on both pages) `PG-09.8 Save as to This device shows the folder and file name in the top bar`, `PG-09.8 a file name already in the folder asks Replace or Cancel`, `PG-09.8 the File menu heading names the folder and file`, `PG-09.8 an opened file shows its file name with a file icon`, `axe finds no accessibility violations in the linked file badge and the Replace question in light and dark`.
- Pattern to copy: the logo tooltip (`editor-top-bar.svelte:40` to `:60`), `open-with-unsaved-changes-dialog.svelte`, `tests/e2e/diagram-files.ts:33` to `:40` (an init script changing the File System Access API).

## Steps

1. `git pull` on `feat/saving`.
2. `save-places.ts` changes and tests; `preview-saving.svelte.ts` and `preview-folder.ts` with unit tests; run `cd apps/web && bunx --bun vitest run src/lib/features/diagrams src/lib/features/design-preview`.
3. The badge, the top bar prop, the Replace dialog, the preview wiring and messages.
4. Update parts 1 and 2's e2e tests as the Code section says; `saving-linked-folder-preview.spec.ts`; `bun run check`.
5. Commit (`feat:[#248] the linked folder and file in the top bar and the Replace question on the design preview`) with Status and Handoff, push, wait for CI.

## Done when

- On `/d/online-shop` in Chromium, Save as > This device opens the folder window, then the top bar shows the folder icon and `<folder>/<name>.dbts.json` with its tooltip and the File menu heading names it; an existing name asks Replace or Cancel; `?show=opened-file` shows the file icon and the name alone; every test passes in CI.
- Handoff has the review list for the owner: these states and how to reach them, plus the reminder that nothing is written on the preview.

## Review before ending

- Handoff names the `LinkedFile` type, `linkedFilePath`, the badge and the Replace dialog as built, for parts 4 to 7.
- Tick this part in README Status and rewrite README Handoff; Left says the plan pauses for the owner's review (D3, D9).
