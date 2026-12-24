# docs-view The docs view and the data dictionary (#146)

Every diagram gets a read-only reference of its own: an overview, a page for each table, a search, links to a table or a column that people paste elsewhere, and the whole as a PDF. It covers DC-01 to DC-07 and EX-09 in `docs/plans/acceptance/03-import-export.md` and CO-16 in `docs/plans/acceptance/01-canvas-editor.md`, decided in D26 to D30 of `docs/plans/archive/phase-2-criteria/README.md`.

Nothing of it exists yet. It is written from the diagram as it is, so there is nothing to keep in step.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue docs-view part N from docs/plans/tasks/docs-view/README.md.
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
| Worktree | `worktrees/docs-view` | 2026-12-24 |
| Branch | `feat/docs-view` from `origin/develop` at `df246d58`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#146] summary` | 2026-12-24 |
| Pull request | #1023 (draft; part 7 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #146 (DC-01), with #147 to #152 (DC-02 to DC-07), #143 (EX-09) and CO-16's; part sub-issues #1016 to #1022 (label `part`) | 2026-12-24 |
| Criteria | DC-01.1 to DC-01.6, DC-02.1 to DC-02.5, DC-03.1 to DC-03.3, DC-04.1, DC-04.2, DC-05.1 to DC-05.5, DC-06.1 to DC-06.4, DC-07.1 to DC-07.3, EX-09.1 to EX-09.3, every criterion of CO-16, and SH-03.1's Docs (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/docs-view`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#146] merge develop into feat/docs-view"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/docs-view/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Another session builds code mode's screens (`features/code-mode/`, the view switch in `shell/editor-top-bar.svelte`, the canvas area of `shell/diagram-editor.svelte`, `apps/web/src/lib/core/`): in those files change only what a part needs, and little.
- The docs never change the diagram: no input but the search, no operation sent to the core, no save, no tab lock.
- Names and comments are shown as text, never as HTML or Markdown, on the pages, in the PDF and in the addresses.
- The pages are one set of components with an address builder and a source of the document given to them: the diagram's own docs, the shared ones, the embed and the design preview differ in nothing else.
- Sizes on `develop` (gzip): first load 164,677 of 190,000, all JavaScript 619,344 of 620,000, so this task raises the second, as little as possible. The docs load with their route, the PDF writer with the first PDF. Write the sizes in Handoff after every part.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-overview.md` | opus | #1016 | The docs' description and `/d/<id>/docs` opened on its own (DC-01.1, DC-01.2, DC-01.5, DC-01.4 in static mode) |
| 2 | `part-02-a-page-per-table.md` | opus | #1017 | Table pages and links to a column (DC-02, DC-04) |
| 3 | `part-03-search-and-speed.md` | opus | #1018 | The docs' own search, history of visits and the `docs` budget (DC-03, DC-01.6) |
| 4 | `part-04-from-the-editor.md` | opus | #1019 | The Docs button, View docs, Show on canvas, unsaved changes, and column links in the Tables list (DC-01.3, DC-07, CO-16) |
| 5 | `part-05-public-docs.md` | opus | #1020 | Docs on the server, of a public diagram and in an embed (DC-01.4, DC-06, SH-03.1's Docs) |
| 6 | `part-06-the-pdf-writer.md` | opus | #1021 | The data dictionary as a PDF file, written in the browser (DC-05.1 to DC-05.3, EX-09.2) |
| 7 | `part-07-download-and-the-whole.md` | opus | #1022 | Data dictionary in the export dialog and the docs, its budgets, and the pull request ready (EX-09, DC-05.4, DC-05.5) |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 The overview (2026-12-24)
- [x] Part 2 A page per table (2026-12-24)
- [x] Part 3 Search and speed (2026-12-25)
- [x] Part 4 From the editor (2026-12-25)
- [x] Part 5 Public docs (2026-12-25)
- [x] Part 6 The PDF writer (2026-12-25)
- [x] Part 7 Download and the whole (2026-12-25)

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/docs-view`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): new screens go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-24, adviser): one description of the docs is made from the document (tables in order, their columns, keys, links, checks), and the pages, the search and the PDF all read it. Reason: DC-05.2 asks the PDF for what the pages show, and three readers of the model would drift apart.
- D4 (2026-12-24, adviser): CO-16 is part of this task. Reason: its link is the docs' link (D27 of phase-2-criteria).
- D5 (2026-12-24, part 1): the page makes the description, from the document the core writes (`serialize` without marking it saved), and the core gets no new request. Measured on 2,000 tables (3.7 MB): 4 to 5 ms to parse and 4 to 9 ms to describe on the laptop. Reason: a description made in the core would cost core.wasm, a second implementation and its fixtures, and save a few milliseconds.
- D6 (2026-12-24, part 1): the overview's Enums are the diagram's named enums. An inline `enum('a', 'b')` of MySQL has no name and no other column can use it, so its values belong to its column's row (DC-02.4).
- D7 (2026-12-24, part 1): `totalGzipBytes` goes from 620,000 to 630,000 (627,059 measured). Reason: `develop` had 656 bytes left and the docs' pages are 7.7 kB.
- D8 (2026-12-24, part 1): a table named `.` or `..` is encoded twice in its address (`%252E`), since a browser takes a dot segment for a step in the path even when it is percent-encoded.
- D9 (2026-12-24, part 2): `totalGzipBytes` goes from 630,000 to 640,000 (631,667 measured). Reason: the table pages are 4.6 kB and part 1 left 2.9 kB.
- D10 (2026-12-25, part 3): the `docs` budgets are 1,250 ms to open 2,000 tables, 50 ms for an answer and no task over 50 ms. Reason: 874 ms and 17 ms at worst on CI, the first times the spread of CI's runners (as the DBML import's budget), plus about 10%.
- D11 (2026-12-25, part 3): the docs' search is its own, over the description on the page, and lists the first 50 tables and the first 50 columns with the count of all. A text with a dot also finds `table.column` and `schema.table`. Reason: 2 ms at most for 22,000 columns on the laptop, so the core would add only a wait.
- D12 (2026-12-25, part 3): long lists (the overview's tables and enums, the list at the side) draw 50 rows a frame, nearest to the window first, with the height of the rest kept free, and not only the rows in view. Reason: everything is in the page after about 3 seconds for 2,000 tables, so the browser's own search finds it.
- D13 (2026-12-25, part 3): on the page of a table that is not there the search is part of the page, not the dialog. Reason: a dialog would cover the message and the link to the overview.
- D14 (2026-12-25, part 4): the editor stays mounted behind its diagram's docs. A layout above both routes (`features/shell/editor-host.svelte`) shows the component the editor's route names, and behind the docs it is inert, transparent and has `content-visibility: hidden`. Reason: the session, tab lock, undo steps, autosave and view stay as they are with no code to save and restore them, and the browser neither lays out nor paints it. It costs the memory an open editor takes, a clock every 30 seconds and its autosave; the docs opened from it start no second core. An editor that never opens the docs has one more element around it, with no box of its own.
- D15 (2026-12-25, part 4): Show on canvas is a link to the editor with `?table=<id>` and `&column=<id>`, taken off the address once shown. Reason: it works from docs opened on their own and in a new tab, and ids outlive a rename that is not saved. A column is shown as the command palette does it: its table located, its row marked and its name field in focus.
- D16 (2026-12-25, part 4): dialogs open in the real editor close when the browser's Back leads to the docs, since they are drawn over the whole page. The questions about a save (a revision conflict, a file changed on disk) stay. Reason: they are about the save that goes on behind the docs.
- D17 (2026-12-25, part 5): `totalGzipBytes` goes from 640,000 to 650,000 (643,723 measured). Reason: the shared docs, the docs embed and the choice in the Embed dialog are 5.2 kB and part 4 left 1.5 kB.
- D18 (2026-12-25, part 5): `GET /api/diagrams/{diagram_id}` has an `ETag` and answers 304, as the shared diagram does. The tag is the revision, with the share id while the diagram is public, since the answer has the visibility too and it changes without a save. Reason: the owner's docs ask every 30 seconds, and a large diagram is megabytes.
- D19 (2026-12-25, part 5): in an embed's docs there is no Back to diagram, no Show on canvas and no theme button; Open in DBTableSketch opens the same page of the shared docs in a new tab, as the canvas embed's bar does. Reason: nothing else of the app may be reached in the frame, and an embed has the visitor's system's theme.
- D20 (2026-12-25, part 5): Show on canvas in the shared docs leads to the shared view, which selects and centers the table (a column selects its table, whose panel lists it). Reason: the review of part 4.
- D21 (2026-12-25, part 5): for a private diagram the whole Embed entry stays disabled with "Make the diagram public to share it." (SH-02.1), so DC-06.4's own sentence for the Docs choice is not in the app. Reason: the dialog with the choice cannot open then. The adviser rewords DC-06.4.
- D22 (2026-12-25, part 6): the PDF writer is our own, `apps/web/src/lib/features/docs/pdf/`: 10.2 kB of JavaScript (gzip) in its worker and 1.4 kB on the page. Reason: the smallest library that embeds and subsets these fonts is 206 kB with a font engine of 326 kB beside it, another is 279 kB, and the pages need only text, boxes and links.
- D23 (2026-12-25, part 6): the fonts are IBM Plex Sans (regular and semibold), IBM Plex Mono and, for arrows and signs such as `≥` that those lack, Noto Sans Math, from the `@fontsource` packages (OFL-1.1, now on the list of allowed licenses). They come in one file for each script, and the worker fetches only those a diagram has characters for: 59 kB for one in English, 456 kB is all 19 files, of which 256 kB is the signs. Latin with accents, Vietnamese, Greek and Cyrillic are drawn. Any other character (Chinese, Arabic, Bengali, emoji) is a box that is searched and copied as itself, and the cover names it.
- D24 (2026-12-25, part 6): in the PDF, References and Referenced by are tables with a column each for the columns, the kind, the name and the actions, where the docs' page has a line with an arrow; the contents have the overview's schema and group headings; enums are in their columns' type cells and have no page of their own. Reason: DC-05.1 fixes the page count at the tables plus two, and a table needs no sign the fonts lack.
- D25 (2026-12-25, part 6): a scope is a smaller document (`documentInScope`), described as the whole one is. Relationships that leave it are left out, so the counts are the scope's and no other table is named by a key. A comment that mentions another table is kept as written. Reason: EX-09.2 and EX-01.2.
- D26 (2026-12-25, part 6): the limit for a save that redraws the open docs of 2,000 tables is 50 ms, no longer 200. Reason: the first CI run had no task over 50 ms, and it is the limit of the other `docs` budget.
- D27 (2026-12-25, part 7): `totalGzipBytes` goes from 650,000 to 660,000 (657,156 measured), and the PDF's writer has no budget of its own. Reason: 11.7 kB of it is the writer, which loads with the first PDF, and one number by the known rule is enough for it.
- D28 (2026-12-25, part 7): the idle prefetch does not load the PDF's writer or fonts, so a first PDF needs a connection; without one the app says "The PDF could not be written. If you are offline, connect and try again." Reason: DC-05.4 wants no request before a PDF is asked for, and PG-10.2 is about Phase 1's features.
- D29 (2026-12-25, part 7): Download PDF is in the shared docs too, but not in an embed. Reason: it is the same bar and costs nothing, while the page around an embed may forbid a frame's downloads; Open in DBTableSketch leads to docs that have it.
- D30 (2026-12-25, part 7): the design preview writes the data dictionary as the editor does. Reason: its docs already have the document to write from.
- D31 (2026-12-25, part 7): the fonts' license and copyright lines ship as `licenses/pdf-fonts.txt` in both builds, from `apps/web/static/`, and a unit test compares the file with the packages. Reason: the OFL asks for them beside the font files, and no other notice shipped with the app before.
- D32 (2026-12-25, part 7): the `pdf` budget is 700 ms for 500 tables and no task over 50 ms. Reason: two CI runs of the same code took 346 ms and 535 ms, and the docs of 2,000 tables opened in 556 ms and 762 ms in them; the slowest such opening on CI was 874 ms (D10), so a runner like that one takes about 614 ms, plus about 10%. A first budget of 500 ms, from the faster run alone, failed on the slower runner.
- D33 (2026-12-25, part 7): with code mode merged, `totalGzipBytes` is 820,000 (809,850 measured: code mode's 771,235 and the docs' 38,600). Reason: 810,000 would leave 150 bytes. Code mode's `codeEditorGzipBytes` stays 150,000.
- D34 (2026-12-25, part 7): behind the docs the code editor leaves the page, as when Canvas is chosen (`isResting` of `code-pane.svelte`): what was typed is sent, no edit, place or format is asked for any more, and the text with its undo steps, the cursor, the folds and the scroll come back with the editor. Errors keep the schema waiting. Reason: it is the way code mode rests already, and an editor nobody sees would measure itself at no size.
- D35 (2026-12-25, part 7): the docs read the open diagram with `waitsForCode: false`, so they never wait for typed code, and never mark the diagram as saved; when that code arrives the revision changes and they read again. The export dialog's PDF waits for it, as every export does (CM-04.6).
- D36 (2026-12-25, part 7): Show on canvas opens Split when only the code was on the page, or Canvas where there is no room for both. Reason: without a canvas it would show nothing.

## Handoff

- Done: parts 1 to 7. Part 7 is the PDF's two ways to a download: Download PDF in the docs' bar (the diagram's own and the shared docs, not an embed) and Data dictionary (PDF) in File > Export with its scope, in the editor and the design preview. Every criterion in Base has a test that names it.
- CI: every check passed on part 7's code but the new `pdf` budget, first timed wrongly and then set too tight for a slow runner (D32). The merge of develop came after that; `gh pr ready` runs once every check on the head commit has passed, so a pull request that is no longer a draft had them all.
- For the adviser: DC-06.4 needs new words (D21): for a private diagram the whole Embed entry is disabled with "Make the diagram public to share it.". EX-11.1 to EX-11.4 are not this task's; AdonisJS migrations are the one format the editor does not write yet.
- For the adviser: the website's landing page lists the PDF among the export formats, since its facts test (WS-02.3) follows the editor's formats.
- Code mode (#1005) is merged in: the table menu has Show in code and then View docs, the View menu has the three views and then Docs, the bar has the view switch and then Docs. `docs-code-mode.spec.ts` tests both in one app, on the design preview and a diagram of this browser (D34 to D36).
- Left: nothing in this task. Offline, a first PDF fails with a message (D28); installing the app for offline use (PG-18) could load its writer.
- Sizes (gzip) with code mode: first load 166,384 of 190,000, the code editor 136,118 of 150,000, all JavaScript 809,850 of 820,000, measured on the laptop. The server image was 16,853,491 of 17,670,000 on CI before the merge.
- Speed (CI): the PDF of 500 tables 346 and 535 ms with no long task; the docs of 2,000 tables open in 556 and 762 ms.
- Decisions: D5 to D36.
- Files: of part 7, `apps/web/src/lib/features/docs/` (`download-data-dictionary.ts`, `download-pdf-button.svelte`, `pdf/document-data-dictionary.ts`, `pdf/font-licenses.test.ts`), `i18n/download-pdf-messages.ts`, `features/code-mode/show-canvas-beside-code.ts` and `code-pane.svelte`, `import-export/editor-export-source.ts` and `editor-written-formats.ts`, `design-preview/preview-export-source.ts`, `apps/web/static/licenses/pdf-fonts.txt`, `apps/web/tests/e2e/docs-code-mode.spec.ts`, `docs-pdf.spec.ts` and `docs-pdf-pages.ts`, `apps/web/tests/server/docs-whole.spec.ts`, `apps/web/tests/performance/pdf-speed.spec.ts`, `website/lib/landing/product-facts.ts`.
- Open questions: none.
