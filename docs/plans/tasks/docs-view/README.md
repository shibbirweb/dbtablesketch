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
| Pull request | PULL_REQUEST (draft; part 7 marks it ready) | 2026-12-24 |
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
- [ ] Part 1 The overview
- [ ] Part 2 A page per table
- [ ] Part 3 Search and speed
- [ ] Part 4 From the editor
- [ ] Part 5 Public docs
- [ ] Part 6 The PDF writer
- [ ] Part 7 Download and the whole

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/docs-view`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): new screens go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-24, adviser): one description of the docs is made from the document (tables in order, their columns, keys, links, checks), and the pages, the search and the PDF all read it. Reason: DC-05.2 asks the PDF for what the pages show, and three readers of the model would drift apart.
- D4 (2026-12-24, adviser): CO-16 is part of this task. Reason: its link is the docs' link (D27 of phase-2-criteria).

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 7.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D4.
- Files: none yet.
- Open questions: none.
