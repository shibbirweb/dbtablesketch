# core-handoff The core handoff: SQL on real databases, import and export dialogs, crash recovery

Finishes what the temporary TypeScript core left open (PROGRESS.md, Next up 1): exported SQL runs on real MySQL and PostgreSQL in CI (EX-02.2), the conformance suite covers every Phase 1 request (CR-05), SQL files open from File > Open (PG-09.1), the import dialog on the design preview and the real editor (IM-01 to IM-04), the preview's export dialog on the real editor (EX-01.1), a crashed core worker restarts with the work restored (CR-02.4) and importing 1 MB of SQL never blocks the page (CR-02.2). Not in this plan: image export (EX-07, EX-08, and with it EX-01.2), Make a copy into another diagram (DM-04.2, moved to saving), saving itself.

The work is split into 10 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue core-handoff part N from docs/plans/tasks/core-handoff/README.md.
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
| Worktree | `worktrees/core-handoff` | 2026-12-06 |
| Branch | `feat/core-handoff` from `origin/develop` at `a22ed92`; every part pulls it first | 2026-12-06 |
| Commits | `<type>:[#N] summary`, `#N` the feature issue of the part (Parts table) | 2026-12-06 |
| Pull request | #459 (draft; part 10 marks it ready) | 2026-12-06 |
| CI | every part | 2026-12-06 |
| Issues | features #136 EX-02, #254 CR-05, #248 PG-09, #121 IM-01, #122 IM-02, #123 IM-03, #124 IM-04, #135 EX-01, #251 CR-02; part sub-issues in the Parts table (label `part`) | 2026-12-06 |
| Criteria | EX-02.2, IM-01.1, IM-01.2, IM-02.1, IM-03.1, IM-04.1, EX-01.1 in `docs/plans/acceptance/03-import-export.md`; PG-09.1 in `02-diagrams-and-storage.md`; CR-02.1, CR-02.2, CR-02.4, CR-05.1, CR-05.2 in `07-platform.md` | 2026-12-06 |

The core's handoff from 2026-11-30 (HISTORY.md, "Core handoff") is background only: the parts' Known facts were checked against the code on `a22ed92` and win where they differ.

The preview (`apps/web/src/lib/features/design-preview/`) is the reference: read it to copy behavior, never to change it, except where a part adds the import dialog to it (part 4) or moves a component into `canvas-ui/` with its look and behavior unchanged (part 7).

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/core-handoff`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- UI code reaches the core only through `CoreClient` and `CoreSession` (`#lib/core`, `#lib/state/core-session.svelte.ts`); never import `ts-core` from UI code (CR-02.3).
- The real editor matches the preview exactly: look, cursors, focus, shortcuts, menus (AGENTS.md, The design preview). Behavior tests run the same steps on both pages: loop over `sides` from `apps/web/tests/e2e/canvas-behavior-pages.ts` and name the criterion in the test title.
- New e2e tests go in the spec file the part names, never in `editor-design-preview.spec.ts` or `canvas-behavior.spec.ts`.
- No em-dash characters in any file.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-sql-on-databases.md` | opus | #449 | A `sql` CI job runs every SQL fixture's export on MySQL 8.4, PostgreSQL 15 and PostgreSQL 19 (EX-02.2) |
| 1b | `part-01b-index-prefix-length.md` | opus | #460 | Index parts keep a MySQL prefix length in the model, file format version 5, the importer and the MySQL exporter; mediawiki runs on MySQL 8.4, which finishes part 1 (D9, D10) |
| 2 | `part-02-conformance-coverage.md` | sonnet | #450 | A `layout.auto` conformance check and a coverage test: every Phase 1 request, operation and error code covered (CR-05.1, CR-05.2) |
| 3 | `part-03-open-sql-files.md` | opus | #451 | File > Open, the list's Open and a dropped `.sql` file open as a new diagram, with the open warnings shown (PG-09.1) |
| 4 | `part-04-import-dialog-preview.md` | opus | #452 | The import dialog in `canvas-ui/import-dialog/`, on the preview's File > Import and Mod+I, reading with a real core (D12) |
| 4b | `part-04b-import-on-preview.md` | opus | #462 | Import on the preview adds the tables (Keep both or Override, one undo step); the plan pauses for the owner to approve the look (D12) |
| 5 | `part-05-import-dialog-editor.md` | opus | #453 | File > Import and Mod+I on the real editor: paste or upload, detected format and dialect with override, counts and log (IM-01.1, IM-02.1, IM-04.1) |
| 6 | `part-06-import-clashes-and-drop.md` | opus | #454 | Name clashes with Keep both or Override, apply as one undo step, a file dropped on the open editor goes to the dialog (IM-03.1, IM-01.2) |
| 7 | `part-07-export-dialog-shared.md` | sonnet | #455 | The preview's export dialog moved into `canvas-ui/` with props, the preview unchanged |
| 8 | `part-08-export-dialog-editor.md` | opus | #456 | File > Export, its submenu and Mod+E on the real editor; SQL, JSON and DBML written by the core for the chosen scope (EX-01.1) |
| 9 | `part-09-worker-crash-recovery.md` | opus | #457 | A crashed core worker restarts, the diagram comes back from its recovery draft, pending requests fail and a toast says the undo history was lost (CR-02.4) |
| 10 | `part-10-import-speed-and-ready.md` | opus | #458 | A speed test: no main-thread task over 50 ms while the core imports 1 MB of SQL (CR-02.2); every check green, the pull request ready |

The parts run one at a time, in order: 1b finishes 1, 4b and 5 build on 4, 6 on 4b and 5, 8 on 7, 10 on 5.

## Status

- [x] Plan drafted 2026-12-06.
- [x] Part 1 SQL on databases (finished by part 1b, D10: all three `sql (...)` jobs pass on `03a207f`)
- [x] Part 1b Index prefix length
- [x] Part 2 Conformance coverage
- [x] Part 3 Open SQL files
- [x] Part 4 Import dialog on the preview
- [ ] Part 4b Import on the preview
- [ ] Part 5 Import dialog on the editor
- [ ] Part 6 Import clashes and drop
- [ ] Part 7 Export dialog shared
- [ ] Part 8 Export dialog on the editor
- [ ] Part 9 Worker crash recovery
- [ ] Part 10 Import speed and ready

## Decisions

- D1 (2026-12-06): every part commits and pushes to `feat/core-handoff`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-06): parts 2 and 7 run on Sonnet, the rest on Opus. Reason: part 2 is a check and a test from an exact list, part 7 a move with the props written out; the others need judgment (exporter fixes on real databases, preview parity, crash handling, speed).
- D3 (2026-12-06): the import dialog is built once in `canvas-ui/` and shown on the preview first (part 4); the plan pauses after part 4 until the owner approves its look on `/d/online-shop`, then parts 5 and 6 put the same component on the real editor. Reason: the owner's answer (2026-12-06); the preview had no import dialog and the preview is the reference.
- D4 (2026-12-06): the real editor gets the preview's export dialog (part 8, EX-01.1). Image formats stay as the preview shows them, since neither page can write images yet; EX-01.2 ("every format respects the scope") waits for image export (EX-07, EX-08), a later task. Reason: the owner chose to include the export dialog (2026-12-06); image export turned out not to exist on either page (`design-preview/preview-export.ts:1` to `:4`), so it is assumed out of scope (Open questions).
- D5 (2026-12-06): DM-04.2 (Make a copy into another diagram) moves to Next up 2, saving. Reason: the owner (2026-12-06).
- D6 (2026-12-06): EX-02.2 runs on PostgreSQL 15 and 19, the oldest and newest supported majors, and MySQL 8.4; the criterion's "(15 and 18 at the time of writing, verify)" now reads 15 and 19. Reason: postgresql.org versioning page read 2026-12-06: 19.0 released 2026-11-19, 14 unsupported since 2026-11-12; `postgres:19` and `mysql:8.4` images exist on Docker Hub.
- D7 (2026-12-06): the CR-05.1 coverage test treats only these as outside Phase 1: requests `diff` (VH-05, Phase 2), `dbml.get` and `dbml.edit` (Code mode, Phase 2), and error `internal` (no request causes it on purpose). `layout.auto` is Phase 1 (Reset all positions, CV-05.2, #429) and gets a check. Reason: `03-feature-scope.md` Phase 2, `09-core-interface.md:467` to `:510`; coverage measured on `a22ed92`.
- D8 (2026-12-06): `sql-on-databases.test.ts` leaves out pagila and adventureworks. Reason: their columns use domains (`year`, `"Flag"`, `"Name"` and others) and adventureworks also `uuid-ossp`'s `uuid_generate_v1()`, objects the importer skips on purpose, so their export cannot run without them (CI run 47564520681: `type "year" does not exist`, `type "flag" does not exist`). Checked on a local PostgreSQL 15: both exports ran once the domains and the extension were created first (pagila also needed a stand-in `uuidv7()`, which PostgreSQL has only from 18), so no exporter bug is hidden.
- D9 (2026-12-06): a column index part keeps an optional MySQL prefix length (`length`), in the model and file format version 5 (an upgrade step that only moves the version on); the importer keeps it, the MySQL exporter writes it, PostgreSQL leaves it out; no UI edits it in this plan. Reason: the owner chose this over a fixed export prefix or leaving mediawiki out (2026-12-06, part 1's question 1), as the only choice that keeps the schema.
- D10 (2026-12-06): part 1b runs instead of resuming part 1 and ticks Part 1 too once all three `sql (...)` jobs pass. Reason: part 1's remaining steps (5, 6) are exactly the CI result 1b produces; a second session for part 1 would only re-read CI. The importer's lower-cased quoted type names (part 1's finding) are issue #461, outside this plan.
- D11 (2026-12-06): an SQL file opened from the list, File > Open or a drop is read by a short-lived core session into a new diagram (named after the file, a new id) and handed to the editor as a `.dbts.json` file with no handle; the core's open warnings show in one toast (the first three, then "and N more"). Reason: the editor route needs the diagram's id before the core opens anything, as for a new diagram (`create-new-diagram.ts`), with no protocol change; Save to file then never writes over the `.sql`. The full log belongs to the import dialog (parts 4 to 6). The preview opens no SQL, so there is nothing to match.
- D12 (2026-12-06): the import dialog's flow lives in an `ImportFlow` state class behind an `ImportSource` port, so the preview and the real editor share the dialog and only supply a source. The preview reads input in a short-lived core session opened on its current diagram (converted with the parity fixtures' converter, moved into `design-preview/preview-document.ts`), so counts, warnings and name clashes are real. Applying on the preview is its own part, 4b, and the owner's approval pause (D3) moves from after part 4 to after part 4b, so the owner reviews the whole flow. Reason: part 4 would otherwise hold the dialog, the flow, the preview source and a reverse converter in one session.

## Handoff

Each part replaces this section when it ends.

- Done: part 4. The import dialog `canvas-ui/import-dialog/import-dialog.svelte` (props `{ flow, isOpen, onOpenChange }`, `data-import-dialog`) on the preview's File > Import and Mod+I, reading with a real core on the preview's current diagram. Unit tests: `import-flow.svelte.test.ts` (5) and `design-preview/preview-import-source.test.ts` (1, IM-03.1 clashes are real); all web unit tests (332) and `bun run check` pass. E2e: `tests/e2e/import-design-preview.spec.ts` (6 tests, preview only; the selects are found with `getByRole("combobox", { name: /^Format/ })`, since `getByLabel("Format")` also matches the "2. Format" section). CI: on `8bcbe41` only those three select tests failed (strict mode); fixed in the next commit, see its CI.
- API for parts 4b and 5:
  - `ImportSource` (`import-source.ts`): `parse(bytes, format?, dialect?) => Promise<ImportReading>`, `discard(importId) => Promise<void>`, `apply(importId, onConflict: ImportConflictChoice) => Promise<void>`. `ImportReading` is `RequestResult<"import.parse">`, `ImportConflictChoice` is `"keep_both" | "override"`.
  - `ImportFlow` (`import-flow.svelte.ts`, `new ImportFlow(source)`): state `sourceKind` (`ImportSourceKind`, `"paste" | "upload"`), `pastedText`, `fileName`, `isReading`, `reading`, `problem` (any thrown error's message), `format` and `dialect` (the reading's, or the one chosen while it is read again; null before a read), `conflictChoice`, derived `canImport` (a reading with tables, groups or notes, not reading). Methods `readPastedText()`, `readFile(file)`, `chooseFormat(format)` (sends the dialect only for `sql`), `chooseDialect(dialect)`, `apply()` (calls `source.apply`, then starts over; throws what the source throws), `close()` (discards the reading, starts over). A read discards the previous reading first; a late answer to an older read is discarded.
  - The dialog calls `flow.apply()` then `onOpenChange(false)`, and shows a failed apply in `toast.error`. The page's `onOpenChange(false)` calls `flow.close()` then `closeImport()` (`preview-editor.svelte`, next to `<ExportDialog>`).
  - `CoreSession.parseImport(bytes, format?, dialect?)`, `discardImport(importId)`, `applyImport(importId, onConflict)` (tracked as a pending edit and refreshes the summary, like `apply`). `LayoutState.isImportDialogOpen`, `openImport()`, `closeImport()`.
  - `createPreviewImportSource(diagram, startSession)` (`design-preview/preview-import-source.ts`): one short-lived session per reading, opened on `documentFromSample(...)` of the current diagram (id `design-preview`, name `Design preview`), kept in a `Map` by `import_id`, closed on discard. `apply` throws "Import on the design preview comes in part 4b": part 4b replaces it.
  - `documentFromSample(sample, { id, name, description? })` in `design-preview/preview-document.ts`; `buildPreviewFixture` calls it, the fixture files did not change.
- Dialog states on `/d/online-shop`, for the owner's review after part 4b (open with File > Import or Ctrl/Cmd+I):
  1. Empty: "Paste text" checked and focused, Read and Import disabled.
  2. Upload: click "Upload a file": "Choose file" and "No file chosen"; choosing a `.sql` or `.json` reads it at once and shows its name.
  3. Reading: section 3 says "Reading..." while the core reads.
  4. A reading: paste SQL with new tables (for example `CREATE TABLE gift_cards (id serial PRIMARY KEY);` plus a `CREATE VIEW ...`) and Read: section 2 shows Format "SQL" and SQL dialect "PostgreSQL", section 3 the counts and the log (a "Line 9" badge and "Skipped: CREATE VIEW ..."), or "No warnings and no skipped statements." Import is enabled.
  5. Override: change SQL dialect to MySQL: it reads again and the log adds "The input is MySQL and the diagram is PostgreSQL; column types are kept as written" (no line badge).
  6. A problem: change Format to "Diagram file" for SQL text: "The file is not valid JSON." in red, Import disabled.
  7. Name clashes: paste `CREATE TABLE orders (id bigint PRIMARY KEY);`: section 4 "These tables already exist: orders" with "Keep both" (checked) and "Override existing".
  8. Nothing to import: SQL with only a view: counts are all 0 and "Nothing to import: no tables, groups or notes were found.", Import disabled.
  9. Import in this part shows a toast "Import on the design preview comes in part 4b" and keeps the dialog open.
- Changes from Code: (a) extra messages `pasteDetail`, `uploadDetail` (the radio cards' detail line, as in the export dialog), `noFileChosen`, `dialects` (`MySQL`, `PostgreSQL`), `nothingToImport` and `noLog`. (b) `ImportFlow` also keeps `format` and `dialect`, so the selects keep their value while a reading is redone or failed, and section 2 shows once `format` or `problem` is set. (c) `fixtureGroupId` is no longer exported (nothing imported it), so `preview-fixtures.ts` re-exports nothing. (d) An added unit test for the preview source. (e) No CHANGELOG line: the preview's import does nothing yet; part 4b or 5 adds it.
- Left: parts 4b to 10. The plan pauses after part 4b for the owner's approval of the dialog's look and flow (D12).
- Decisions: D1 to D12; none new.
- Files: `apps/web/src/lib/features/canvas-ui/import-dialog/{import-source.ts,import-flow.svelte.ts,import-flow.svelte.test.ts,import-dialog.svelte}`, `apps/web/src/lib/features/design-preview/{preview-document.ts,preview-import-source.ts,preview-import-source.test.ts,preview-editor.svelte}`, `apps/web/src/lib/state/{core-session.svelte.ts,layout-state.svelte.ts}`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/design-parity/preview-fixtures.ts`, `apps/web/tests/e2e/import-design-preview.spec.ts`.
- Found, not fixed: none.
- Open questions: (2) from part 1, for the owner, not blocking parts 1 to 7: D4 keeps image export (EX-07, EX-08) and so EX-01.2 out of this plan; say if image export should join it instead.
