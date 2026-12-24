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
- [ ] Part 6 The PDF writer
- [ ] Part 7 Download and the whole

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

## Handoff

- Done: parts 1 to 5. On a server the docs opened on their own follow every save (DC-01.4) and answer as the editor does (DC-06.2); a public diagram has docs at `/s/<share id>/docs`, behind Docs in the shared view (DC-06.1); the docs embed is `/embed/<share id>/docs`, chosen as Docs in the Embed dialog (DC-06.3, SH-03.1).
- CI: when part 5 began, `a2f76154` (part 4's code) had one failure, `docs-table.spec.ts` DC-04.1 on both sides: Show on canvas had come between the two Copy link buttons the test tabs through. The test is fixed in a commit of its own. The other end-to-end shards passed, part 4's `docs-from-editor.spec.ts` among them; `server e2e` of that commit had not finished when part 5 pushed, which cancels it. CI on part 5's commit is still open: no browser has run `tests/e2e/docs-public.spec.ts` (6 tests) or `tests/server/docs-public.spec.ts` (8 tests). Part 6 reads them first.
- Checked locally: format, lint, types, every unit test of the app and of `scripts/`, every test of the server crate, clippy, and the static build with its sizes. Not checked: the server build, and anything in a browser.
- For part 6, to read in the `server e2e` log: "A save of 2,000 tables in the open docs, tasks over 50 ms". The test allows 200 ms, a guess that no run has confirmed. `keep-unchanged-docs.ts` keeps the objects of the tables a save did not change, so only the others are drawn again.
- For the adviser: DC-06.4 needs new words (D21).
- Checked by the adviser on 2026-12-25: every check on the head commits of parts 1 to 3 passed; part 4 is reviewed, its one red test is fixed in `f1d18e14`; part 5 is reviewed while part 6 runs, and what is found comes to its session.
- Left: parts 6 and 7.
- How it works: `followed-docs.svelte` with `FollowedDocument` (`followed-document.svelte.ts`) reads through `SharedDiagram`, the 30 second rule of the shared view, and gives `docs-page.svelte` each document. `diagram-docs-page.svelte` uses it on a server unless the editor behind the docs has the diagram. `features/sharing/shared-docs.svelte` is the shared docs and the embed's. `diagramAddress` null leaves Back to diagram and Show on canvas out; `inAppDocsAddress` marks an embed.
- A followed document that can no longer be read, or a table that a save renamed, shows as on a fresh visit: "This diagram is not shared.", "This diagram is not on this server" or "No table named".
- `app.html` takes "embed" in an address for an embed only before `/docs/`, since a schema or a table can have that name.
- The design preview has the shared docs at `/design-preview/shared-view/docs` and the docs embed at `/design-preview/shared-view/embed/docs`.
- For parts 6 and 7: a new route that is the editor or its docs goes in the route lists of `editor-host.svelte.ts`. Listeners on the window or the document in either editor must do nothing while `host.isBehindDocs` (the canvases look for `[inert]` themselves). `useEditorHost()` is there only below `d/[id]` and `draw/d/[id]`, not in the shared docs.
- For part 7: Data dictionary in the docs can use the `readDocument` of `docs-page.svelte`, so it has the unsaved changes too. In an embed a download needs the frame's permission only when it is sandboxed; decide whether the embed offers it.
- With code mode (#1005): the docs read `controller.readOpenDocument()` and read again when the session's revision changes, so text that follows later reaches them. It touches `diagram-editor.svelte`, `editor-commands`' callers and the top bar's `afterViewSwitch` snippet, not `editor-top-bar.svelte` or `editor-commands.ts`.
- For every part: a dialog or menu over the docs takes `preventScroll={false}`, as the search's does. The page lock of `bits-ui` sets styles that every element takes over, a task of about 90 ms with 2,000 tables on the page. The `performance` job runs for changes in `features/docs/` too.
- What the steps do not do: until all is drawn (about 3 s for 2,000 tables) the browser's own search misses the rows still to come; a table's own page is drawn at once, however many columns it has; a page that is reloaded, or left for the editor, has no remembered heights, so its place is not kept exactly.
- For every part: a docs link inside a line of text needs an underline (`docs-relationships.svelte`); axe refuses color alone (`link-in-text-block`).
- `serialize` refuses a file of a newer app, so `read-saved-document.ts` and `readOpenDocument` show those from their own bytes.
- Decisions: D5 to D21.
- Files: `apps/web/src/lib/features/docs/`, `features/sharing/` (`shared-docs.svelte`, `shared-diagram-unopened.svelte`, `embed-dialog.svelte`, `share-link.ts`, `shared-view.svelte`), `lib/server-api/sharing-client.ts` (`readOwnDiagram`), `features/shell/editor-host.svelte` and `.svelte.ts`, `show-on-canvas.svelte.ts` and `show-on-canvas-address.ts`, `features/canvas-ui/docs-link-button.svelte`, `i18n/docs-messages.ts` and `copy-link-messages.ts`, `docsPath` in `storage/diagram-place.ts`, the routes `docs/[...tablePath]` below `d/[id]`, `draw/d/[id]`, `s/[shareId]`, `embed/[shareId]` and `design-preview/shared-view`, `crates/dbtablesketch-server/src/features/entity_tag.rs`, `apps/web/tests/e2e/docs-*.spec.ts`, `docs-pages.ts` and `docs-public-pages.ts`, `apps/web/tests/server/docs-public.spec.ts`, `apps/web/tests/performance/docs-speed.spec.ts`.
- Sizes (gzip): first load 165,651 of 190,000, all JavaScript 643,723 of 650,000. Measure with nothing else running: a reading taken after the build and the `scripts/` tests ran side by side was far off (731,945).
- Local: a new worktree has no `apps/web/src/lib/core/wasm-modules`; it is copied from the sharing worktree, whose `crates/` was the same.
- Open questions: none.
