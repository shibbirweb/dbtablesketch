# Acceptance: Diagrams and storage (DM, PG, VH, AC)

Plan: [02-feature-inventory.md](../02-feature-inventory.md), storage:
[09-core-interface.md](../09-core-interface.md#persistence), UI:
[11-ui-architecture.md](../11-ui-architecture.md#saving-and-recovery). Rules:
[README.md](README.md).

## DM-04 Make a copy

Phase 1 (static mode).

- [x] DM-04.1 File > Make a copy creates a new local diagram with the same content, new ids and the name "Copy of ...", and opens it. (#355)
- [x] DM-04.2 Make a copy can instead append the content into another local diagram; name clashes follow IM-03 (keep both or override). (#480)

## PG-08 Save to browser storage

Phase 1.

- [x] PG-08.1 Save (Ctrl/Cmd+S) writes the diagram to IndexedDB; reloading the page and opening it from the list restores it exactly. (#350)
- [x] PG-08.2 The diagram list shows every saved diagram with name, dialect, table count and last saved time, sorted by last saved; diagrams can be renamed and deleted (with confirmation). (#346)
- [x] PG-08.3 A recovery draft is written shortly after every change; after a crash or a closed tab, reopening the diagram offers to restore the unsaved changes. (#355)
- [x] PG-08.4 Leaving the page with unsaved changes asks for confirmation. (#355)
- [x] PG-08.5 When browser storage is full or blocked, saving shows a clear message and offers Save as instead (PG-11.1, which replaced Save to file). (#350)
- [x] PG-08.6 Opening a diagram that is already open in another tab opens it read-only with a banner; "Edit here" takes over editing, and the first tab turns read-only. (#355)
- [x] PG-08.7 File > Close and the logo in the top bar take the user back to the diagram list; with unsaved changes the editor first asks to Save, Don't save or Cancel, and Cancel stays in the editor (owner request 2026-12-01). (#382)
- [x] PG-08.8 The first Save asks the browser to keep the app's storage (`navigator.storage.persist()`), so the browser does not clear saved diagrams to free disk space; if the browser says no, the diagram list shows a short note that the browser may clear saved diagrams and suggests saving a file with Save as (owner request 2026-12-02). (#480)
- [x] PG-08.9 Opening the app without a diagram link reopens the diagram that was open last; the logo and File > Close still go to the diagram list, and a diagram that no longer exists opens the list (owner request 2026-12-03). (#480)

## PG-09 Open, upload and save to file

Phase 1.

- [x] PG-09.1 File > Open, drag and drop onto the page, and the list's Open button accept `.dbts.json` and `.sql` files (`.dbml` joins with DBML import, IM-09, in Phase 2).
- [x] PG-09.2 Save writes `.dbts.json` back to the opened (linked) file where the File System Access API exists (Chrome, Edge), and Save as > Download downloads a file elsewhere (Firefox, Safari). (#350)
- [x] PG-09.3 The saved file is pretty-printed with stable key order, so saving an unchanged diagram twice produces identical files. (#350)
- [x] PG-09.4 A file with a newer `format_version` than the app knows opens read-only with a warning (with CR-06). (#489)
- [x] PG-09.5 Where the File System Access API exists (Chrome, Edge), a diagram opened from a `.dbts.json` file or saved with Save as > This device is linked to that file: the file handle is kept in browser storage with the diagram, so the link survives a reload, a closed tab and an app update (owner request 2026-12-02). (#480)
- [x] PG-09.6 Save (Ctrl/Cmd+S) on a linked diagram writes the linked file as well as browser storage, in the PG-09.3 format. The first Save after a reload asks the browser's write permission; if it is refused or the file is gone (moved or deleted), browser storage is still saved and a message says the file was not written and offers Save as. (#480)
- [x] PG-09.7 Before writing a linked file, Save checks whether the file changed on disk since the app last read or wrote it; if it did, the editor asks to Overwrite, Open the file's version or Cancel, and never overwrites it silently. (#480)
- [x] PG-09.8 A linked diagram shows its file name in the diagram list and the editor's File menu; File > Unlink file stops writing to the file (the file stays on disk), and Save as to another file moves the link there. The new menu items and the file name are added to the design preview first and shown to the owner. Firefox and Safari have no linked files: Save writes browser storage and Save as > Download downloads, as in PG-09.2. Save as > This device asks for a folder and writes the file in it, and the top bar shows the linked folder and file name (`Projects/orders.dbts.json`); a file opened or dropped from the computer shows only its file name, since browsers never tell a page a file's folder path (owner, 2026-12-06). (#480)
- [x] PG-09.9 Save on a linked file asks for write permission on the click itself, before the diagram is serialized, so the browser's permission prompt is never blocked; the recovery draft (PG-08.3) is kept until the file is written and removed after (owner request 2026-12-03). (#480)
- [x] PG-09.10 File > Open offers This device (a file) and Browser (the diagram list). With unsaved changes it asks whether to open the diagram in this window (Save, Don't save or Cancel first) or in a new window; dropping a file with Shift held opens it in a new tab. (#480)

## PG-11 Save as dialog

Phase 1 (owner request 2026-12-03). The dialog, the save status and the
first-visit question are added to the design preview first and shown to
the owner.

- [x] PG-11.1 File > Save as (Ctrl/Cmd+Shift+S, replacing Save to file) opens a dialog with the file name, the format (`.dbts.json`) and where to save: This device (a linked file, PG-09.5), Browser (browser storage, PG-08) or Download. Where the File System Access API is missing, This device is hidden and Download is offered instead. (#480)
- [x] PG-11.2 The place used last is selected the next time the dialog opens, and the file name starts as the diagram's name; saving moves the diagram's save place to the chosen one. (#480)
- [x] PG-11.3 The top bar's save status says whether there are unsaved changes or all changes are saved, and where; clicking it saves, or opens Save as when the diagram has never been saved. (#480)
- [x] PG-11.4 On the first visit, before anything is saved, the app asks where new diagrams are saved (This device or Browser) or Decide later (the work stays as a recovery draft until saved); the answer is remembered, can be changed in settings, and the question can be turned off. (#480)

## PG-17 Autosave for browser and linked files

Phase 1 (owner request 2026-12-03).

- [x] PG-17.1 A diagram saved to the browser or to a linked file saves itself about a second after editing stops, and at least every 20 seconds while editing goes on; the save status (PG-11.3) shows each save. (#480)
- [x] PG-17.2 Autosave is on by default and switches off in the File menu (remembered in this browser); when it is off, Save works by hand as before. (#480)
- [x] PG-17.3 Autosave never asks for file permission by itself: after a reload, a linked file waits for one click on the save status or Save to resume, while browser storage keeps saving. (#480)
- [x] PG-17.4 Autosave never overwrites a file changed on disk (PG-09.7), pauses while the diagram is read-only (PG-08.6), and turns off for a diagram that has never been saved. (#480)

## PG-10 Static mode on GitHub Pages

Phase 1.

- [x] PG-10.1 The static app is deployed under `/dbtablesketch/app/`; deep links such as `/dbtablesketch/app/d/<id>` load the editor. (#496)
- [x] PG-10.2 Static mode never calls a server other than its own static files, until the user connects a cloud storage provider (PG-12 to PG-15, after the stable release) or installs the app (PG-18). The app prefetches its on-demand code after start, so with the network blocked once the app has loaded, every Phase 1 feature still works. (#496)
- [x] PG-10.3 Help > About shows the version and channel and links the source code and docs. (#489)
