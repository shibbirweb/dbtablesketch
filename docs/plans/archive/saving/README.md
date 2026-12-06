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
- [x] Part 4 Linked file storage (2026-12-06)
- [x] Part 5 Save a linked file (2026-12-06)
- [x] Part 6 Changed on disk and Unlink (2026-12-06)
- [x] Part 7 Save as and the save status (2026-12-06)
- [x] Part 8 First visit and keeping storage (2026-12-06)
- [x] Part 9 Autosave (2026-12-06)
- [x] Part 10 Open choices (2026-12-06)
- [x] Part 11 Reopen the last diagram (2026-12-06)
- [x] Part 12 Copy into a diagram and ready (2026-12-06)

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
- D12 (2026-12-06): Open the file's version (PG-09.7) also writes the file's version to browser storage, so the diagram shows saved, not unsaved as part 6's Code section said. Reason: the design preview marks it saved (`preview-saving.svelte.ts` `openFileVersion`, `saving-dialogs-preview.spec.ts` expects "saved now"), and the preview wins (AGENTS.md).
- D13 (2026-12-06): reopening the last diagram (PG-08.9) is a stored saving preference, `isReopenLastDiagramOn`, on by default and not shown in Preferences; the e2e default storage state turns it off and the PG-08.9 tests turn it on. The redirect runs only on the page load that enters the app at `/` (`afterNavigate` type `enter`), so the logo and File > Close still show the list. Reason: about 20 e2e files load the start page after opening a diagram and would otherwise be redirected; the preview has no start page, so nothing to match.

## Handoff

Each part replaces this section when it ends.

- Stopped: part 12 done; every part is done. The pull request is ready once CI passes on the head commit (see the last bullet); the adviser checks it, merges and folds the plan.
- Done: part 12, built as the Code section says. `copyIntoDiagram` in `make-diagram-copy.ts` (keeps a Download save place, D4); `createDiagramCommands` takes `openMakeCopy`, `makeCopy()` opens the dialog and `makeCopyAs(choice)` makes a new diagram (DM-04.1) or adds into a saved one and toasts "Added to <name>" (DM-04.2); `diagram-editor.svelte` renders `MakeCopyDialog` with `copyTargets` from `savedDiagramChoices()`, now shared with Open > Browser. `new-and-copy.spec.ts` DM-04.1 clicks Make a copy in the dialog.
- Changes from the Code section: `makeCopy` returns `void` (it only opens the dialog), so `editor-commands.ts` no longer voids it; an unreadable list still opens the dialog with only A new diagram. One more unit test: a Download save place stays after a copy.
- Criteria and the tests that cover them, for ticking at the fold:
  - DM-04.2: `make-diagram-copy.test.ts`, `saving-copy-into.spec.ts`, `saving-dialogs-preview.spec.ts`.
  - PG-08.8: `storage-persistence.svelte.test.ts`, `diagram-storage-controller.svelte.test.ts`, `saving-keep-storage.spec.ts`.
  - PG-08.9: `last-diagram.test.ts`, `saving-reopen-last.spec.ts`.
  - PG-09.5: `file-links.test.ts`, `browser-storage.test.ts`, `diagram-storage-controller.svelte.test.ts`, `saving-linked-files.spec.ts`.
  - PG-09.6: `diagram-storage-controller.svelte.test.ts`, `saving-linked-files.spec.ts`.
  - PG-09.7: `diagram-storage-controller.svelte.test.ts`, `file-links.test.ts`, `saving-linked-files.spec.ts`, `saving-dialogs-preview.spec.ts`.
  - PG-09.8: `diagram-storage-controller.svelte.test.ts`, `diagram-list-state.svelte.test.ts`, `save-places.test.ts`, `preview-saving.svelte.test.ts`, `saving-linked-files.spec.ts`, `saving-file-menu-preview.spec.ts`, `saving-linked-folder-preview.spec.ts`.
  - PG-09.9: `diagram-storage-controller.svelte.test.ts`, `saving-linked-files.spec.ts`.
  - PG-09.10: `file-transfer.test.ts`, `saving-open-choices.spec.ts`, `saving-file-menu-preview.spec.ts`.
  - PG-11.1: `save-places.test.ts`, `diagram-storage-controller.svelte.test.ts`, `saving-save-as.spec.ts`.
  - PG-11.2: `save-places.test.ts`, `saving-preferences.svelte.test.ts`, `diagram-storage-controller.svelte.test.ts`, `saving-save-as.spec.ts`.
  - PG-11.3: `save-places.test.ts`, `preview-saving.svelte.test.ts`, `diagram-storage-controller.svelte.test.ts`, `saving-save-as.spec.ts`.
  - PG-11.4: `saving-preferences.svelte.test.ts`, `create-new-diagram.test.ts`, `saving-first-visit.spec.ts`, `saving-dialogs-preview.spec.ts`, `saving-autosave.spec.ts`.
  - PG-17.1 to PG-17.4: `autosave-timer.test.ts` (17.1), `diagram-storage-controller.svelte.test.ts`, `preview-saving.svelte.test.ts` (17.1, 17.2), `saving-preferences.svelte.test.ts` (17.2), `saving-autosave.spec.ts`.
- Wording that no longer matches the built behavior: PG-08.8 ("suggests Save to file"), PG-09.5 ("saved with Save to file"), PG-09.6 ("offers Save to file") and PG-09.8 ("Save to file to another file moves the link there", "Save to file downloads") still name Save to file, which Save as replaced (PG-11.1); PG-08.5 and PG-09.2 (ticked) do too. PG-09.8 also says the link is to the file, where Save as > This device links a folder and a file name (D9).
- Left: the adviser's check, merge and fold.
- Decisions: D1 to D13.
- Files: `make-diagram-copy.ts` and its test, `create-diagram-commands.ts`, `diagram-commands.ts`, `commands/editor-commands.ts`, `shell/diagram-editor.svelte`; e2e `saving-copy-into.spec.ts` (new), `new-and-copy.spec.ts`; `CHANGELOG.md`. Web vitest for the touched folders passes (101 tests), `bun run check` passes. e2e not run locally (CI only); CI: see the part's head commit on #480.
- CI: the first run of `373b116` failed `e2e (app 3/3)`: the new DM-04.2 test expected MySQL for Inventory, whose stored document is the blog fixture (PostgreSQL), fixed in the next commit; and RL-09.2 (`relationships.spec.ts:472`) timed out because toasts covered the Redo button, not caused by this part (it passed on `bf2c3b7`).
- Open questions: none.
