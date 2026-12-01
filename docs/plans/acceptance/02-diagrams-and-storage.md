# Acceptance: Diagrams and storage (DM, PG, VH, AC)

Plan: [02-feature-inventory.md](../02-feature-inventory.md), storage:
[09-core-interface.md](../09-core-interface.md#persistence), UI:
[11-ui-architecture.md](../11-ui-architecture.md#saving-and-recovery). Rules:
[README.md](README.md).

## DM-04 Make a copy

Phase 1 (static mode).

- [x] DM-04.1 File > Make a copy creates a new local diagram with the same content, new ids and the name "Copy of ...", and opens it. (#355)
- [ ] DM-04.2 Make a copy can instead append the content into another local diagram; name clashes follow IM-03 (keep both or override).

## PG-08 Save to browser storage

Phase 1.

- [x] PG-08.1 Save (Ctrl/Cmd+S) writes the diagram to IndexedDB; reloading the page and opening it from the list restores it exactly. (#350)
- [x] PG-08.2 The diagram list shows every saved diagram with name, dialect, table count and last saved time, sorted by last saved; diagrams can be renamed and deleted (with confirmation). (#346)
- [x] PG-08.3 A recovery draft is written shortly after every change; after a crash or a closed tab, reopening the diagram offers to restore the unsaved changes. (#355)
- [x] PG-08.4 Leaving the page with unsaved changes asks for confirmation. (#355)
- [x] PG-08.5 When browser storage is full or blocked, saving shows a clear message and offers Save to file instead. (#350)
- [x] PG-08.6 Opening a diagram that is already open in another tab opens it read-only with a banner; "Edit here" takes over editing, and the first tab turns read-only. (#355)
- [x] PG-08.7 File > Close and the logo in the top bar take the user back to the diagram list; with unsaved changes the editor first asks to Save, Don't save or Cancel, and Cancel stays in the editor (owner request 2026-12-01). (#382)

## PG-09 Open, upload and save to file

Phase 1.

- [ ] PG-09.1 File > Open, drag and drop onto the page, and the list's Open button accept `.dbts.json` and `.sql` files (`.dbml` joins with DBML import, IM-09, in Phase 2).
- [x] PG-09.2 Save to file writes `.dbts.json` back to the opened file where the File System Access API exists (Chrome, Edge), and downloads a file elsewhere (Firefox, Safari). (#350)
- [x] PG-09.3 The saved file is pretty-printed with stable key order, so saving an unchanged diagram twice produces identical files. (#350)
- [ ] PG-09.4 A file with a newer `format_version` than the app knows opens read-only with a warning (with CR-06).

## PG-10 Static mode on GitHub Pages

Phase 1.

- [ ] PG-10.1 The static app is deployed under `/dbtablesketch/app/`; deep links such as `/dbtablesketch/app/d/<id>` load the editor.
- [ ] PG-10.2 Static mode never calls a server other than its own static files. The app prefetches its on-demand code after start, so with the network blocked once the app has loaded, every Phase 1 feature still works.
- [ ] PG-10.3 Help > About shows the version and channel and links the source code and docs.
