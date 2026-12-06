# core-handoff The core handoff: SQL on real databases, import and export dialogs, crash recovery

Finishes what the temporary TypeScript core left open (PROGRESS.md, Next up 1): exported SQL runs on real MySQL and PostgreSQL in CI (EX-02.2), the conformance suite covers every Phase 1 request (CR-05), SQL files open from File > Open (PG-09.1), the import dialog on the design preview and the real editor (IM-01 to IM-04), the preview's export dialog on the real editor (EX-01.1), image export as WebP, PNG, JPG and SVG drawn by our own renderer for the chosen scope (EX-07, EX-08, EX-01.2), a crashed core worker restarts with the work restored (CR-02.4) and importing 1 MB of SQL never blocks the page (CR-02.2). Not in this plan: Make a copy into another diagram (DM-04.2, moved to saving), saving itself.

The work is split into short parts (16 with 1b, 4b, 7b and 8b to 8d). Run each part in its own new session so the context stays small.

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
| Issues | features #136 EX-02, #254 CR-05, #248 PG-09, #121 IM-01, #122 IM-02, #123 IM-03, #124 IM-04, #135 EX-01, #141 EX-07, #142 EX-08, #251 CR-02; part sub-issues in the Parts table (label `part`) | 2026-12-06 |
| Criteria | EX-02.2, IM-01.1, IM-01.2, IM-02.1, IM-03.1, IM-04.1, EX-01.1, EX-01.2, EX-07.1 to EX-07.5, EX-08.1 in `docs/plans/acceptance/03-import-export.md`; CV-02.2 and CV-04.3 (the image export part) in `01-canvas-editor.md`; PG-09.1 in `02-diagrams-and-storage.md`; CR-02.1, CR-02.2, CR-02.4, CR-05.1, CR-05.2 in `07-platform.md` | 2026-12-06 |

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
| 7b | `part-07b-sql-export-options.md` | opus | #466 | The core's SQL export honors drop statements, comments and a transaction (PostgreSQL), and the script with every option runs twice on the three databases (D16) |
| 8 | `part-08-export-dialog-editor.md` | opus | #456 | File > Export, its submenu and Mod+E on the real editor; SQL, JSON and DBML written by the core for the chosen scope (EX-01.1) |
| 8b | `part-08b-image-renderer.md` | opus | #463 | Our own SVG renderer draws `render.get` data for a scope: Online docs or Print style, transparent or white background, text as text in the system fonts (D17), no watermark or minimap (EX-08.1, EX-07.2, EX-07.4, CV-02.2, CV-04.3) |
| 8c | `part-08c-image-download.md` | opus | #464 | WebP, PNG, JPG and SVG download on the real editor with quality and scale, the size limits refused, every format respects the scope (EX-07.1, EX-07.3, EX-07.5, EX-01.2) |
| 8d | `part-08d-image-parity.md` | opus | #465 | A pixel test compares the image renderer with the real canvas on both fixtures |
| 9 | `part-09-worker-crash-recovery.md` | opus | #457 | A crashed core worker restarts, the diagram comes back from its recovery draft, pending requests fail and a toast says the undo history was lost (CR-02.4) |
| 10 | `part-10-import-speed-and-ready.md` | opus | #458 | A speed test: no main-thread task over 50 ms while the core imports 1 MB of SQL (CR-02.2); every check green, the pull request ready |

The parts run one at a time, in order: 1b finishes 1, 4b and 5 build on 4, 6 on 4b and 5, 7b on 7, 8 on 7b, 8b to 8d on 8 (8d last of them), 10 on 5.

## Status

- [x] Plan drafted 2026-12-06.
- [x] Part 1 SQL on databases (finished by part 1b, D10: all three `sql (...)` jobs pass on `03a207f`)
- [x] Part 1b Index prefix length
- [x] Part 2 Conformance coverage
- [x] Part 3 Open SQL files
- [x] Part 4 Import dialog on the preview
- [x] Part 4b Import on the preview
- [x] Part 5 Import dialog on the editor
- [x] Part 6 Import clashes and drop
- [x] Part 7 Export dialog shared
- [x] Part 7b SQL export options
- [x] Part 8 Export dialog on the editor
- [x] Part 8b Image renderer
- [x] Part 8c Image download
- [ ] Part 8d Image parity (the owner accepted the line bends too, D18; their accepted area in the test is left)
- [ ] Part 9 Worker crash recovery
- [ ] Part 10 Import speed and ready

## Decisions

- D1 (2026-12-06): every part commits and pushes to `feat/core-handoff`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-06): parts 2 and 7 run on Sonnet, the rest on Opus. Reason: part 2 is a check and a test from an exact list, part 7 a move with the props written out; the others need judgment (exporter fixes on real databases, preview parity, crash handling, speed).
- D3 (2026-12-06): the import dialog is built once in `canvas-ui/` and shown on the preview first (part 4); the plan pauses after part 4 until the owner approves its look on `/d/online-shop`, then parts 5 and 6 put the same component on the real editor. Reason: the owner's answer (2026-12-06); the preview had no import dialog and the preview is the reference.
- D4 (2026-12-06): the real editor gets the preview's export dialog (part 8, EX-01.1). Image formats stay as the preview shows them, since neither page can write images yet; EX-01.2 ("every format respects the scope") waits for image export (EX-07, EX-08), a later task. Reason: the owner chose to include the export dialog (2026-12-06); image export turned out not to exist on either page (`design-preview/preview-export.ts:1` to `:4`), so it is assumed out of scope (Open questions). Replaced for images by D14.
- D5 (2026-12-06): DM-04.2 (Make a copy into another diagram) moves to Next up 2, saving. Reason: the owner (2026-12-06).
- D6 (2026-12-06): EX-02.2 runs on PostgreSQL 15 and 19, the oldest and newest supported majors, and MySQL 8.4; the criterion's "(15 and 18 at the time of writing, verify)" now reads 15 and 19. Reason: postgresql.org versioning page read 2026-12-06: 19.0 released 2026-11-19, 14 unsupported since 2026-11-12; `postgres:19` and `mysql:8.4` images exist on Docker Hub.
- D7 (2026-12-06): the CR-05.1 coverage test treats only these as outside Phase 1: requests `diff` (VH-05, Phase 2), `dbml.get` and `dbml.edit` (Code mode, Phase 2), and error `internal` (no request causes it on purpose). `layout.auto` is Phase 1 (Reset all positions, CV-05.2, #429) and gets a check. Reason: `03-feature-scope.md` Phase 2, `09-core-interface.md:467` to `:510`; coverage measured on `a22ed92`.
- D8 (2026-12-06): `sql-on-databases.test.ts` leaves out pagila and adventureworks. Reason: their columns use domains (`year`, `"Flag"`, `"Name"` and others) and adventureworks also `uuid-ossp`'s `uuid_generate_v1()`, objects the importer skips on purpose, so their export cannot run without them (CI run 47564520681: `type "year" does not exist`, `type "flag" does not exist`). Checked on a local PostgreSQL 15: both exports ran once the domains and the extension were created first (pagila also needed a stand-in `uuidv7()`, which PostgreSQL has only from 18), so no exporter bug is hidden.
- D9 (2026-12-06): a column index part keeps an optional MySQL prefix length (`length`), in the model and file format version 5 (an upgrade step that only moves the version on); the importer keeps it, the MySQL exporter writes it, PostgreSQL leaves it out; no UI edits it in this plan. Reason: the owner chose this over a fixed export prefix or leaving mediawiki out (2026-12-06, part 1's question 1), as the only choice that keeps the schema.
- D10 (2026-12-06): part 1b runs instead of resuming part 1 and ticks Part 1 too once all three `sql (...)` jobs pass. Reason: part 1's remaining steps (5, 6) are exactly the CI result 1b produces; a second session for part 1 would only re-read CI. The importer's lower-cased quoted type names (part 1's finding) are issue #461, outside this plan.
- D11 (2026-12-06): an SQL file opened from the list, File > Open or a drop is read by a short-lived core session into a new diagram (named after the file, a new id) and handed to the editor as a `.dbts.json` file with no handle; the core's open warnings show in one toast (the first three, then "and N more"). Reason: the editor route needs the diagram's id before the core opens anything, as for a new diagram (`create-new-diagram.ts`), with no protocol change; Save to file then never writes over the `.sql`. The full log belongs to the import dialog (parts 4 to 6). The preview opens no SQL, so there is nothing to match.
- D12 (2026-12-06): the import dialog's flow lives in an `ImportFlow` state class behind an `ImportSource` port, so the preview and the real editor share the dialog and only supply a source. The preview reads input in a short-lived core session opened on its current diagram (converted with the parity fixtures' converter, moved into `design-preview/preview-document.ts`), so counts, warnings and name clashes are real. Applying on the preview is its own part, 4b, and the owner's approval pause (D3) moves from after part 4 to after part 4b, so the owner reviews the whole flow. Reason: part 4 would otherwise hold the dialog, the flow, the preview source and a reverse converter in one session.
- D13 (2026-12-06): the owner approved the import dialog's look and flow on `/d/online-shop` (parts 4 and 4b); parts 5 and 6 put the same dialog on the real editor unchanged. Reason: the owner's review after part 4b (D12).
- D14 (2026-12-06): image export joins this plan (EX-07.1 to EX-07.5, EX-08.1, EX-01.2, and the image export parts of CV-02.2 and CV-04.3), as parts 8b to 8d after part 8: our own renderer draws the core's `render.get` data at the `full` detail level as SVG (8b), WebP, PNG and JPG are rasterized from it and every image format downloads on the real editor for the chosen scope (8c), and a pixel test keeps the renderer matching the canvas (8d). The preview's export dialog stays as it is (only JSON downloads there; the other formats say they come with the editor), as D4 does for SQL. Reason: the owner's answer to part 1's question 2 (2026-12-06); `11-ui-architecture.md`, Image export.
- D15 (2026-12-06): a file dropped on an open diagram goes to the import dialog with the file loaded (IM-01.2), on the real editor and the design preview alike, replacing part 3's drop-to-open on both editors; a drop on the diagram list still opens the file (PG-09.1), and PG-09.10's Shift+drop will open it in a new tab. Reason: the owner chose this (2026-12-06) over keeping drop-to-open or asking on each drop; it changes the preview with the owner's approval.
- D16 (2026-12-06): part 7b adds the export dialog's SQL options to the core before part 8 (drop statements, comments, a transaction where the dialect allows it), and part 8's SQL formats are writable only in the diagram's own dialect (MySQL and MariaDB for a MySQL diagram, PostgreSQL for a PostgreSQL one); the others say to switch the dialect. Reason: the core read only `include_records`, so the real dialog would have shown options that change nothing; SQL export writes the diagram's dialect (`sql-exporter.ts:17` to `:27`). Found by the adviser writing part 8's Code; standing rule that a shown option must work.
- D17 (2026-12-06): exported SVGs name the canvas's own system font stacks and embed no font; EX-08.1 drops "fonts embedded" and keeps "text kept as text". Reason: the canvas ships no font files (Tailwind's `font-sans` and `font-mono` system stacks), and a system font cannot be read to embed it; the owner chose this over bundling a font or converting text to paths (2026-12-06), so images match the canvas.
- D18 (2026-12-06): the image comparison (EX-07.2) accepts an antialiasing difference at rounded corners and line-end marks, as the groups at 50% do (`acceptedGroupPixels`): inside each table, group and note corner square and each crow's foot box, up to a set number of differing pixels (set just above the counts part 8d measured: about 6 per table or note corner, 20 per group corner, 15 per crow's foot); the owner extended it the same day to each line's rounded bend, a small box around the bend with its own count just above the most measured (7 pixels where three or four lines bend on top of each other in the Blog sample); every other pixel matches exactly, and an area over its count still fails. Reason: what still differs is the browser's raster of CSS borders, dashed corners and diagonal strokes, which an SVG cannot copy with any sure end; text, layout, colors, icons and badges match. The owner chose this over more renderer work (2026-12-06).

## Handoff

Each part replaces this section when it ends.

- Stopped: part 8d is blocked on the owner again (Open questions). D18's accepted difference is in the test and the online shop passes in both themes; the Blog fails on 5 lines, each by 5 to 7 pixels, at bends that D18's areas do not cover. The part stays unticked.
- Done: part 8d up to its last step. `design-parity-image-export.spec.ts` (4 tests, EX-07.2, both samples, light and dark) compares the real editor's Online docs SVG, inline on a page of its own (`design-parity-image-pages.ts`: the SVG root's view box puts diagram 0, 0 on the preview's origin, the grid hidden as on both canvases, the SVG in its own layer), with the preview at 100%, object by object with `compareEveryObject` (in `design-parity-pages.ts` with `paritySamples`; image comparison areas are trimmed to the preview's canvas by `rectOnCanvas`). D18 is in `acceptedImageAreas` (`design-parity-pages.ts`), used only when the compared side is the image: each table corner square (10 px in, 2 out) may differ by 8 pixels, each group corner square (14 in, 2 out) by 12, each note corner square (8 in, 2 out) by 3, and each crow's foot box (its path's box grown by 2) by 16, just above the most measured on `b7a87b6` (7, 10, 2, 15); an area over its count still fails. Accepted areas now carry their own `pixelLimit` (`AcceptedArea`); the 50% groups' areas keep 2. Renderer fixes, each found from the CI difference images: text measured in the browser drawing the image (`canvasTextMeasurer`, `withTextMeasurer`, `textWidth`; unit tests still estimate), baselines placed as the browser does (`baselineOf`), the card 2 px taller than the core's height with its content inside the 1 px border (`tableCardHeight`), the header's 3 px stripe shaped as CSS draws a rounded top border, the collapse toggle's 16 px box always reserved, a table with no columns drawn as its header alone, the last alternate row rounded, the card border as two rounded rects, the note border as a filled ring, the tape placed from the padding box, `shadow-sm`'s two shadows, a cut enum starting at half the row's content box with its `?` at the right edge, badges from their padding, what follows a cut name starting after its box, icons snapped to whole units, group sides as filled dashes stretched as `group-region-view.svelte` lays them out (the browser draws the tile at a whole number of pixels with the stop moved to the same share and paints each pixel whose center is before it, so a dash is 6 or 7 px of that tile: `sideDashes`), group corners as quarters of one closed dashed ring, line labels drawn after the tables. Unit tests: image export and export source pass (39). `bun run check` passes.
- CI on `454bfca` (run 47601540041): every check passes (27) except `e2e (parity 1/2)` and the `passed` job that waits for it. The online shop tests pass in both themes. The Blog fails in both themes on the same 5 lines (light, dark): `post_tags.post_id->posts.id` 5, 5; `comments.post_id->posts.id` 6, 5; `comments.author_id->users.id` 7, 7; `media.uploader_id->users.id` 5, 6; `post_media.post_id->posts.id` 6, 6. Every table, group and note passes.
  - Where: in each, a cluster of 4 or 5 pixels at one of two spots, where three or four lines into the same column (`posts.id`, `users.id`) take their rounded bend on top of each other, plus 1 or 2 single pixels at a group corner or dash end. The bends use the same path and stroke as the canvas (`route.path`, 1.5 px); the canvas's curve carries slightly more coverage, the same raster difference as on the crow's feet, and three overlapping bends add it up past the color tolerance. A single bend (the online shop) stays within it.
  - Images (preview, image, difference): `~/prefetch/dbtablesketch/core-handoff/part-08d-differences/line-bends/` (light `post_tags.post_id`, cluster at 369 to 373, 229 to 232; dark `comments.author_id`, at 1389 to 1393, 463 to 466); the corner images from before D18 are one folder up.
- Left: the owner's answer, then part 8d's last step (another accepted area in the test, or renderer work on the bends), then parts 9, 10. Neither fixture shows line labels or the labels notation, so those are not compared.
- Decisions: D1 to D18.
- Files: `apps/web/tests/e2e/{design-parity-image-export.spec.ts,design-parity-image-pages.ts,design-parity-pages.ts,design-parity.spec.ts}`, `apps/web/src/lib/features/canvas-ui/image-export/{diagram-svg.ts,diagram-svg.test.ts,svg-tables.ts,svg-lines.ts,svg-text.ts,svg-icons.ts,svg-groups-notes.ts}`, `apps/web/src/lib/features/import-export/editor-export-source.ts`.
- Found, not fixed: `part-09-worker-crash-recovery.md` has uncommitted changes in this worktree that part 8d did not make (the adviser's part 9 Code section, by its time); left as found, not committed.
- Open questions: should D18 also cover a line's rounded bend, for example a box around each bend of a line's route with up to 6 differing pixels, every other pixel exact? The Blog's two spots where several lines bend together differ by 4 or 5 pixels each, which is the only thing still failing. The alternative is renderer work to copy the canvas's curve coverage, with no sure end.
