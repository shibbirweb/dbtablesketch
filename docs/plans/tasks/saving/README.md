# saving Saving in static mode: Save as, linked files, autosave, open choices, copy into a diagram

Delivers PROGRESS.md Next up 1 (D20 of `04-decisions.md`): the Save as dialog with This device, Browser and Download (PG-11.1, PG-11.2), the clickable save status (PG-11.3), the first-visit question and a Preferences dialog (PG-11.4), diagrams linked to a file on disk that Save writes too, with permission asked on the click, a check for changes on disk and Unlink file (PG-09.5 to PG-09.9), File > Open offering This device and Browser with this window or a new one (PG-09.10), autosave (PG-17), asking the browser to keep the app's storage (PG-08.8), reopening the last diagram (PG-08.9) and Make a copy into another diagram (DM-04.2). Every new dialog, menu item and status goes into the design preview first and the plan pauses for the owner's approval after part 3 (D20). Not in this plan: install and offline (PG-18), merging changes made elsewhere (PG-19), lock (DM-12), editable images (EX-13), the HTML file (EX-14), cloud storage (D19), static mode on Pages (PG-10).

The work is split into 13 short parts (12 plus 3b). Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue saving part N from docs/plans/tasks/saving/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/saving` | 2026-12-06 |
| Branch | `feat/saving` from `origin/develop` at `acba9b1`; every part pulls it first | 2026-12-06 |
| Commits | `<type>:[#N] summary`, `#N` the feature issue of the part (Parts table) | 2026-12-06 |
| Pull request | #480 (draft; part 12 marks it ready) | 2026-12-06 |
| CI | every part | 2026-12-06 |
| Issues | features #111 DM-04, #247 PG-08, #248 PG-09, #409 PG-11, #415 PG-17; part sub-issues in the Parts table (label `part`) | 2026-12-06 |
| Criteria | DM-04.2, PG-08.8, PG-08.9, PG-09.5 to PG-09.10, PG-11.1 to PG-11.4, PG-17.1 to PG-17.4 in `docs/plans/acceptance/02-diagrams-and-storage.md` | 2026-12-06 |

The preview (`apps/web/src/lib/features/design-preview/`, `/d/online-shop`) is the reference. Parts 1 to 3 add this plan's dialogs, menu items and status to it as the design (D20, approved changes only inside that folder plus the shared components the parts name); later parts read it to copy look and behavior, never to change it, unless the owner's review asks for a change.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/saving`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- UI code reaches the core only through `CoreClient` and `CoreSession`; storage only through `StorageAdapter`, `FileStorage` and the classes in `apps/web/src/lib/storage/` (10-architecture.md, Frontend patterns).
- The real editor matches the preview exactly: look, wording, focus, shortcuts, menus (AGENTS.md, The design preview). A behavior both pages have is tested on both: loop over `sides` from `apps/web/tests/e2e/canvas-behavior-pages.ts` and name the criterion in the test title.
- The File System Access API exists only in Chromium; e2e tests fake it with `page.addInitScript` the way `apps/web/tests/e2e/diagram-files.ts` does, and also cover the browser without it.
- New e2e tests go in the spec file the part names, never in `editor-design-preview.spec.ts`, `canvas-behavior.spec.ts` or `open-and-save.spec.ts`.
- No em-dash characters in any file.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-save-as-preview.md` | opus | #468 | The Save as dialog (This device, Browser, Download) and the clickable save status, on the preview with a simulated save |
| 2 | `part-02-file-menu-preview.md` | opus | #469 | The preview's File menu: Open as This device and Browser (a saved diagrams dialog), the this window or new window question, the linked file name, Unlink file and Autosave |
| 3 | `part-03-dialogs-preview.md` | opus | #470 | On the preview: the first-visit question, the Preferences dialog, the file changed on disk question and the Make a copy dialog; the plan pauses for the owner |
| 3b | `part-03b-linked-folder-preview.md` | opus | #481 | Save as > This device asks for a folder; the top bar shows the linked folder and file name, the File menu heading too, and a Replace question for a name already in the folder, on the preview; the plan pauses again for the owner (D9) |
| 4 | `part-04-linked-file-storage.md` | sonnet | #471 | Browser database version 2 with a `fileLinks` store and a `FileLinks` class keeping each diagram's file handle, name and stamp (PG-09.5) |
| 5 | `part-05-save-linked-file.md` | opus | #472 | Save on a linked diagram writes the file and browser storage, asking write permission on the click before serializing, with the draft kept until written (PG-09.5, PG-09.6, PG-09.9) |
| 6 | `part-06-changed-on-disk-and-unlink.md` | opus | #473 | The changed on disk check with Overwrite, Open the file's version or Cancel; the file name in the list and File menu; Unlink file (PG-09.7, PG-09.8) |
| 7 | `part-07-save-as-and-status.md` | opus | #474 | Save as (Mod+Shift+S) replaces Save to file on the real editor, the last place remembered, the save status clickable (PG-11.1 to PG-11.3) |
| 8 | `part-08-first-visit-and-keep-storage.md` | opus | #475 | The first-visit question, the Preferences dialog, new diagrams saved to the chosen place, `navigator.storage.persist()` on the first save with the list's note (PG-11.4, PG-08.8) |
| 9 | `part-09-autosave.md` | opus | #476 | Autosave for browser and linked files, on by default, a File menu switch, never asking permission or overwriting a changed file (PG-17.1 to PG-17.4) |
| 10 | `part-10-open-choices.md` | opus | #477 | File > Open as This device and Browser, this window or a new window with unsaved changes, Shift+drop opens a new tab (PG-09.10) |
| 11 | `part-11-reopen-last-diagram.md` | sonnet | #478 | Opening the app without a diagram link reopens the last diagram; the logo and File > Close still reach the list (PG-08.9) |
| 12 | `part-12-copy-into-diagram-and-ready.md` | opus | #479 | Make a copy into another diagram with name clashes as in import (DM-04.2); every check green, the pull request ready |

The parts run one at a time, in order: 2 and 3 build on 1, 3b on 3, the plan pauses after 3b (D3, D9), 5 and 6 on 4, 7 on 5 and 6, 8 and 9 on 7, 10 on 2 and 7, 12 on 3.

## Status

- [x] Plan drafted 2026-12-06.
- [x] Part 1 Save as on the preview (2026-12-06)
- [x] Part 2 File menu on the preview (2026-12-06)
- [x] Part 3 Dialogs on the preview (2026-12-06)
- [x] Part 3b Linked folder on the preview (2026-12-06)
- [ ] Part 4 Linked file storage
- [ ] Part 5 Save a linked file
- [ ] Part 6 Changed on disk and Unlink
- [ ] Part 7 Save as and the save status
- [ ] Part 8 First visit and keeping storage
- [ ] Part 9 Autosave
- [ ] Part 10 Open choices
- [ ] Part 11 Reopen the last diagram
- [ ] Part 12 Copy into a diagram and ready

## Decisions

- D1 (2026-12-06): every part commits and pushes to `feat/saving`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-06): parts 4 and 11 run on Sonnet, the rest on Opus. Reason: part 4 is a new store and a small class copied from `browser-storage.ts` with its tests, part 11 a remembered id and a redirect, both from exact Code sections; the others are preview design, permission timing, autosave timing or merge behavior.
- D3 (2026-12-06): parts 1 to 3 put every new dialog, menu item and status on the design preview with a simulated save; the plan pauses after part 3 until the owner approves them on `/d/online-shop`, and the later parts put the same components on the real editor. Reason: D20 and PG-09.8, PG-11 ("added to the design preview first and shown to the owner").
- D4 (2026-12-06): Download in Save as keeps the diagram in browser storage too; while Download is the diagram's save place, Save writes browser storage and downloads the file again, and autosave writes only browser storage. Reason: the owner's answer (2026-12-06), so work saved in Firefox and Safari still shows in the diagram list.
- D5 (2026-12-06): with This device as the place for new diagrams, Create in the New diagram dialog opens the file picker, so the diagram is linked from the start (and kept in browser storage, PG-09.6); with Browser it is saved to browser storage right away as today; with Decide later it starts as a recovery draft only, and the first Save opens Save as. Reason: the owner's answer (2026-12-06).
- D6 (2026-12-06): the first-visit answer is changed in a new Preferences dialog (File > Preferences in the editor, and a Preferences button on the start page), which holds where new diagrams are saved, whether the first-visit question is asked, and autosave. Reason: the owner's answer (2026-12-06); the app had no settings window.
- D7 (2026-12-06): File > Open becomes a submenu: This device... (Mod+O, the file picker) and Browser..., a dialog listing the diagrams saved in this browser (name, dialect, tables, saved time, linked file name) with Open. Reason: the owner's answer (2026-12-06).
- D8 (2026-12-06): Save as offers This device and Browser where the File System Access API exists and Browser and Download elsewhere (PG-11.1: "Download is offered instead"). Reason: the criterion's wording; a linked file already covers what Download gives in Chromium.
- D9 (2026-12-06): Save as > This device asks for a folder (`showDirectoryPicker`, read and write) and writes the file named in the dialog inside it, asking to Replace when that name is already there; the link keeps the folder's handle and the file name, and the top bar shows the linked folder and file name with a folder icon (`Projects/orders.dbts.json`), as does the File menu heading; the save status then drops its place text. Part 3b puts it on the preview and the plan pauses again for the owner; parts 4, 5 and 7 keep the folder handle. Reason: the owner asked for the full path in the top bar (2026-12-06); browsers never give a page a file's path, and the owner chose the folder over showing the file name only or a typed note. PG-09.8 says so.
- D10 (2026-12-06, assumed): a file opened with Open > This device or dropped is linked by its file handle alone and shows only its file name with a file icon, since the open picker gives no folder; Save as > This device moves it into a chosen folder. Reason: follows from D9; told to the owner at the part 3b review.
- D11 (2026-12-06): the owner approved parts 1 to 3b and asked to continue without a second review ("ok stop the local dev server. and continue"), which also confirms D10. Parts 4 to 12 put the preview's dialogs, menu items, status and linked file badge on the real editor unchanged. Reason: the owner's answer to the review pause (D3, D9).

## Handoff

Each part replaces this section when it ends.

- Stopped: part 3b done. The owner approved parts 1 to 3b and D10 (D11, recorded by the adviser); part 4 is next.
- Done: part 3b, built as the Code section says. `save-places.ts` has `LinkedFile = { folderName: string | null; fileName: string }` and `linkedFilePath(linkedFile)` ("Projects/orders.dbts.json", or the file name alone); `describeSaveStatus` leaves out the place for `device` with a file name ("saved now", "unsaved changes", "saving..."), device without a name keeps " · on this device". New shared components: `features/diagrams/linked-file-badge.svelte` (props `{ linkedFile }`, `data-testid="linked-file"`, `role="note"`, aria-label "Linked file: <path>", `data-icon="folder"` or `data-icon="file"` on the icon, tooltip `messages.linkedFile.inFolder` or `fileOnly` rendered in the header) and `features/diagrams/replace-file-dialog.svelte` (props `{ isOpen, fileName, folderName, onReplace, onCancel }`, `data-replace-file-dialog`, Replace in the default button style). `EditorTopBar` takes `linkedFile?: LinkedFile | null` and shows the badge between the title and the status from `md` up (`max-w-64`). `PreviewSaving` gained `folderName`, `linkedFile`, `replaceQuestion`, `replaceFile()`, `cancelReplace()`, the `chooseFolder` option (without it This device saves with no folder) and exported `PreviewFolder`, `SaveAsOutcome`; `saveAs` returns `"saved" | "asking" | "cancelled"` and keeps Save as open on the last two. `design-preview/preview-folder.ts` has `choosePreviewFolder(showDirectoryPicker?)` (`{ id: "dbtablesketch-save", mode: "readwrite" }`, null on `AbortError` or no folder window, `hasFile` false on `NotFoundError`; never writes) and the `ShowDirectoryPicker` type. The preview passes `chooseFolder: choosePreviewFolder`, shows the badge, names the path in `file.linkedFile`, renders `ReplaceFileDialog` and reads `?show=opened-file`. Messages: new `linkedFile` and `replaceFile` blocks; `saveAs.placeHints.device` and `firstVisit.placeHints.device` reworded.
- Changes from the Code section: the badge has no explicit `tabindex` (svelte-check warns on a `span` with one; the bits-ui trigger's props already give `tabindex="0"`) and needs `role="note"` for its aria-label. `fakeFolderWindow(page, { folderName, existingFileNames?, isCancelled? })` and `folderWindowOpenCount(page)` live in a shared helper `tests/e2e/folder-window.ts` instead of the new spec, since parts 1 to 3's specs need them too (Save as > This device opens the folder window in Chromium now). One more e2e test than listed: `PG-09.8 a cancelled folder window leaves Save as open and the diagram as it was`. A unit test file `preview-folder.test.ts` covers `choosePreviewFolder`.
- For parts 4 to 7: the real editor needs the same `LinkedFile` from its link (folder handle plus file name, D9; file handle alone for opened files, D10), passes it to `EditorTopBar`'s `linkedFile`, uses `linkedFilePath` in the File menu heading and `ReplaceFileDialog` before writing over a name already in the folder. `describeSaveStatus` already drops the place for a linked file, so the real editor's status must only be used together with the badge.
- Review list for the owner on `/d/online-shop` (parts 1 to 3 as in the earlier list, plus 3b; nothing is written on the preview, the folder window only reads whether the name exists):
  - Save as... (Mod+Shift+S) with This device: the hint says "You pick a folder next; Save writes the file there each time"; Save opens the browser's folder window. Cancelling it leaves Save as open and nothing changes.
  - After choosing a folder: the top bar shows a folder icon and `<folder>/<name>.dbts.json` between the diagram name and the status (from medium width up); hover or Tab to it for the tooltip "Save writes <name> in the folder <folder> on this computer. Browsers do not show the folder's full path." The status then reads only "saved now" / "unsaved changes".
  - The File menu heading reads "Linked to <folder>/<name>.dbts.json"; Unlink file removes the badge and the status says "in this browser" again.
  - Save as to This device with a name already in that folder: "Replace <name>.dbts.json?" with Cancel (back to Save as) and Replace.
  - A file opened from the computer (D10, assumed): open `/d/online-shop?show=opened-file`: a file icon and `orders.dbts.json` alone, tooltip "Save writes orders.dbts.json on this computer. Browsers do not show where an opened file is; Save as > This device puts it in a folder you choose."
  - The first-visit question's This device hint now says "A folder on this computer; Save writes the file there".
- Left: the owner's review (D3, D9, D10), then parts 4 to 12.
- Decisions: D1 to D10; none added in part 3b.
- Files: `apps/web/src/lib/features/diagrams/save-places.ts`, `save-places.test.ts`, `linked-file-badge.svelte`, `replace-file-dialog.svelte` (new); `apps/web/src/lib/features/shell/editor-top-bar.svelte`; `apps/web/src/lib/features/design-preview/preview-saving.svelte.ts`, `preview-saving.svelte.test.ts`, `preview-folder.ts`, `preview-folder.test.ts` (new), `preview-editor.svelte`; `apps/web/src/lib/i18n/en.ts`; `apps/web/tests/e2e/folder-window.ts`, `saving-linked-folder-preview.spec.ts` (new), `saving-save-as-preview.spec.ts`, `saving-file-menu-preview.spec.ts`, `saving-dialogs-preview.spec.ts`. Unit tests pass locally (`features/diagrams`, `features/design-preview`, `features/shell`), `bun run check` passes. No CHANGELOG line: the real editor did not change.
- Open questions: none for the runner; D10 waits for the owner's review.
