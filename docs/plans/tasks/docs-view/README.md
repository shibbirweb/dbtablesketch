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
- [ ] Part 4 From the editor
- [ ] Part 5 Public docs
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

## Handoff

- Done: parts 1 to 3. Every table has its page at `<docs>/<table>` or `<docs>/<schema>/<table>`: schema, group, comment, columns, indexes, checks, References and Referenced by. Keys and relationships link to the column they join, a column's link brings its row into view and marks it (`data-docs-linked`) until the next click, and Copy link is beside each column and the table's name.
- Part 3: Ctrl/Cmd+K and Search in the bar open the docs' own search (`docs-search-dialog.svelte`), and the page of a table that is not there has it open on the page (DC-02.5); `docs-search.ts` finds and orders, `docs-search-field.svelte` is the field with its results. Back returns to the page before and its place (DC-03.3). The long lists draw in steps (`docs-stepped-list.svelte`, `draw-in-steps.ts`). DC-01.6 on CI: 2,000 tables open in 537 to 874 ms, a search answers in 17 ms at most, no task over 50 ms.
- CI: all 62 checks on `f137b8ac` (part 3's code) passed.
- Checked by the adviser on 2026-12-25: every check on `640d8071` (part 1), `39678841` (part 2) and `f137b8ac` (part 3) passed; the budgets of D7, D9 and D10 are accepted.
- Left: parts 4 to 7.
- For every part: a dialog or menu over the docs takes `preventScroll={false}`, as the search's does. The page lock of `bits-ui` sets styles that every element takes over, a task of about 90 ms with 2,000 tables on the page. The `performance` job now runs for changes in `features/docs/` too.
- What the steps do not do: until all is drawn (about 3 s for 2,000 tables) the browser's own search misses the rows still to come; a table's own page is drawn at once, however many columns it has; a page that is reloaded, or left for the editor, has no remembered heights, so its place is not kept exactly. When part 5 shows a later save, steps already drawn are redrawn in one task: measure it with 2,000 tables.
- For part 4: `copyText` in `features/sharing/copy-text.ts` copies and says so; `copy-link-button.svelte` has the docs' words for it, and `docsColumnAddress` makes the address CO-16.1 copies. Show on canvas belongs in `docs-column-row.svelte` and beside the heading in `docs-table.svelte`.
- For parts 4 and 5: `docs-page.svelte` takes `readDocument`, `docsAddress`, `diagramAddress` and what to show until it opens, and reads the document once; showing a later save needs it to read again. `serialize` refuses a file of a newer app, so `read-saved-document.ts` shows those from their own bytes; the editor's session needs the same. The shared and embed routes need `docs/[...tablePath]` too, and `resolve` takes it with `tablePath: ""` for the overview.
- For every part: a docs link inside a line of text needs an underline (`docs-relationships.svelte`); axe refuses color alone (`link-in-text-block`).
- Decisions: D5 to D13.
- Files: `apps/web/src/lib/features/docs/`, `apps/web/src/lib/features/sharing/copy-text.ts`, `apps/web/src/lib/i18n/docs-messages.ts`, `docsPath` in `storage/diagram-place.ts`, the routes `d/[id]/docs/[...tablePath]` and `draw/d/[id]/docs/[...tablePath]`, `apps/web/tests/e2e/docs-pages.ts`, `docs-overview.spec.ts`, `docs-table.spec.ts` and `docs-search.spec.ts`, `apps/web/tests/performance/docs-speed.spec.ts`.
- Sizes (gzip): first load 165,416 of 190,000, all JavaScript 634,945 of 640,000.
- Local: a new worktree has no `apps/web/src/lib/core/wasm-modules`; it is copied from the sharing worktree, whose `crates/` was the same.
- Open questions: none.
