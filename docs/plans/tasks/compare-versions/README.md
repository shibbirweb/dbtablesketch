# compare-versions Compare two versions (#157)

A user sees what changed between a tagged version and the open diagram, or between two versions: colored on the canvas and as a list, with the counts. It covers VH-05.1 to VH-05.4 and VH-08.1 to VH-08.3 in `docs/plans/acceptance/02-diagrams-and-storage.md`, and the Compare with current that VH-02.3 and VH-03.1 wait for.

Tagging, listing, opening and restoring versions are built (`archive/version-history/`, or `tasks/version-history/` until it is folded).

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue compare-versions part N from docs/plans/tasks/compare-versions/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What         | Value                                                                                                          | Checked    |
| ------------ | -------------------------------------------------------------------------------------------------------------- | ---------- |
| Worktree     | `worktrees/compare-versions`                                                                                   | 2026-12-24 |
| Branch       | `feat/compare-versions` from `origin/develop` at `3c898633`; each part pulls it first                          | 2026-12-24 |
| Commits      | `<type>:[#157] summary`                                                                                        | 2026-12-24 |
| Pull request | #956 (draft; part 5 marks it ready)                                                                            | 2026-12-24 |
| CI           | every part                                                                                                     | 2026-12-24 |
| Issues       | #157 (VH-05), with #160 (VH-08); part sub-issues #951 to #955 (label `part`)                                   | 2026-12-24 |
| Criteria     | VH-05.1 to VH-05.4, VH-08.1 to VH-08.3, VH-02.3, VH-03.1 (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/compare-versions`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, an apt 403 while installing Playwright. A queued or cancelled `rust (macos-latest)` that no runner took does not keep a part from ending: say so.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session may work in another worktree, on the import dialog (`features/canvas-ui/import-dialog/`): change none of its files. The laptop has 8 GB of memory: one `cargo` command at a time.
- A screen is one component that both pages render; it is drawn first in the design preview (part 2), and the real editor then matches it.
- `core.wasm` has about 2,900 bytes left of its budget and `import.wasm` about 1,700: only part 1 changes Rust, and it says what the difference costs.
- Budgets are never raised: first load 210,000 with about 3,000 left (compare mode, its bar and its list are loaded with `import()` when first opened, and are part of the idle prefetch), all JavaScript 580,000 with about 50,000 left. Write the sizes in Handoff after every part.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/compare-versions/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File                                            | Model | Issue | Output                                                                                                          |
| ---- | ----------------------------------------------- | ----- | ----- | --------------------------------------------------------------------------------------------------------------- |
| 1    | `part-01-the-difference-of-two-documents.md`    | opus  | #951  | `diff` in both cores, on fixture pairs with their expected answer (VH-05.1)                                     |
| 2    | `part-02-compare-mode-in-the-design-preview.md` | opus  | #952  | The colors, the legend and the bar, drawn on the online shop pair from shared components (VH-05.2)              |
| 3    | `part-03-compare-mode-in-the-editor.md`         | opus  | #953  | Compare with current from the version's menu and page, stepping, leaving (VH-05.2 to VH-05.4, VH-02.3, VH-03.1) |
| 4    | `part-04-the-changes-as-a-list.md`              | opus  | #954  | Canvas and List, two columns, Show unchanged (VH-08.1, VH-08.3)                                                 |
| 5    | `part-05-choosing-both-sides.md`                | opus  | #955  | Two selectors and Swap; CHANGELOG and the pull request ready (VH-08.2)                                          |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 The difference of two documents
- [x] Part 2 Compare mode in the design preview (2026-12-24)
- [x] Part 3 Compare mode in the editor (2026-12-24)
- [x] Part 4 The changes as a list (2026-12-24)
- [x] Part 5 Choosing both sides (2026-12-24)

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/compare-versions`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser, the owner may change what the screens look like): the design preview gets compare mode first, and the real editor follows in the same task without waiting for the owner's look. Reason: the owner's standing "never wait"; the design preview stays the place to look.
- D3 (2026-12-24, adviser): compare mode draws one document made of both sides, the newer one with what was removed put back at its old place, opened read-only in a core session of its own. Reason: table heights, lines and hit areas then come from the core as everywhere, a removed column has a row, and the open document is not touched (VH-05.4).
- D4 (2026-12-24, adviser): that document is made from the two files and the `diff` answer in TypeScript, in `packages/file-format`, not in the core. Reason: it is a file made of two files, not the open model, and `core.wasm` has no room for it.
- D5 (2026-12-24, part 1): a changed column order is one change of its table, `column_order` (the ids of the columns both files have, in each file's order), not a change of the columns that moved. Reason: which column of an order moved is a guess, swapped sides then give the exact reverse, and finding it in the core did not fit the room part 1 had in `core.wasm`.
- D6 (2026-12-24, part 1): `diff` takes two files only; the payload with version ids is gone from the protocol. Reason: the core does no I/O and knows no versions; the caller reads both sides from storage.
- D7 (2026-12-24, part 1): what is in an added or removed table is listed with it, a note's `font_size` is layout, and a changed `schema_id` is listed while renaming a named schema is not (VH-05.1 has no such kind). Reason: the criterion lists every added and removed column, and calls size layout.
- D8 (2026-12-24, adviser): the bar counts, and Previous and Next step through, every object of the answer but those inside an added or a removed table (one new table is one addition) and a table whose `changes` are empty (what changed in it is counted itself). Such a table is still drawn as changed. The list shows the same numbers (VH-08.3). Reason: a count then says how many things there are to look at, and nothing is counted twice.
- D9 (2026-12-24, part 2): D8 holds for columns as for tables: a column whose `changes` are empty is not counted (its check is), nor is a check that came or went with its column. Reason: D8's own, nothing is counted twice.
- D10 (2026-12-24, part 2, the owner may change it): the counts are the legend, each beside its sign and color ("+ 9 added"); in compare mode tables, groups, lines and notes lose their own colors, so a color always says what happened; a line shows its sign at its middle. Reason: one row of the bar less, and it fits at 360 px.
- D11 (2026-12-24, part 2): a removed group is drawn around the tables it left without a group, and at its stored box when they are all in other groups. An enum has no place of its own on the canvas, so a step to it shows the first column that uses it. Reason: a region has no position but its tables'.
- D12 (2026-12-24, part 3): Compare with current opens at once from a version's page, also in a tab that may not edit and while the recovery offer waits. Reason: comparing changes nothing, unlike Restore; the offer is still there after leaving. The first visit's question waits until compare mode is left.
- D13 (2026-12-24, part 3): compare mode closes by itself, with a toast that says why, when the diagram behind is opened again (a core restart, Reload after a revision conflict, the file's version) or another tab takes the editing over. Reason: it would show a comparison with something that is not open here any more.
- D14 (2026-12-24, part 4, the owner may change it): in the list a relationship is below the table with the foreign key, which is then listed even when it is the same itself (without a sign, as on the canvas). What is in a new or a removed table is not listed; its cell says how many columns it has. Reason: each counted change has exactly one row (VH-08.3), and the criterion opens only changed tables.
- D15 (2026-12-24, part 4): Previous and Next keep the bar's order in the list too, so they can move up and down it. Reason: "2 of 24" is then the same change on the canvas and in the list (VH-05.3).
- D16 (2026-12-24, part 5): a pair that was already opened is shown even when another choice was made meanwhile, and a choice that fails goes back to the pair on the screen. Reason: what is drawn is then always what compare mode's core has open.
- D17 (2026-12-24, part 5): a version in use that was deleted elsewhere stays in the selectors until another is chosen. Reason: its comparison is still on the screen and needs its name.

## Handoff

- Done: parts 1 to 5, the whole plan. Each side is the current diagram or any version, chosen in two selectors in the bar, with Swap between them (VH-08.2). The real editor compares a version with the open diagram and its unsaved changes: Compare with current in the version's menu and on its page (`/d/<id>?compare=<version id>`, taken off the address once read), on both builds and in a read-only tab. Exit compare and Escape bring the editor back as it was, with focus on the version's row.
- Checked by the adviser on 2026-12-24: every check on `890b3267` (part 3) and on `96770b09` (part 4) passed.
- Left: the adviser's check, merge and fold. Playwright ran only in CI.
- How it opens: `compareWithCurrent(versionId)` in `diagram-editor.svelte` reads both sides before anything shows: `VersionHistoryState.readForComparison` (a version that is gone or unreadable answers in words, shown as a toast) and `DiagramStorageController.readOpenDocument` (serialized without marking it saved; a newer app's file gives the bytes that were opened). `comparedVersion` then holds the summary, the loaded component, the history and `readSide`. The version it opened with is not read again.
- The sides (part 5), in `compare/`: `compare-side.ts` has a side's key, name and choices; `compared-pair.svelte.ts` (a file the Code section did not name, so that Vitest can test it) reads, compares and opens a pair, drops earlier answers and takes a refused choice back. `compare-mode.svelte` takes `versions`, `startSides`, `readSide` and `onCurrentCompared`, with which the editor knows whether D13 holds: with two versions nothing closes compare mode. The editor notes `openCount` and the tab lock each time the current diagram is read (`comparedDiagram`).
- Another pair gives `ReadOnlyCanvas` and `ChangeList` a new key. The canvas starts at the old one's view (`startView`, `currentView()`); below the list it is mounted only when Canvas is chosen, since it could not measure itself there, and `locate` waits until its document is drawn.
- The editor stays mounted behind compare mode, `invisible` and `inert`: Svelte Flow sets `visibility: visible` on its nodes, so `invisible` alone does not hide them from the keyboard. Its canvas, F6 (`editorRegions`), shortcuts, paste and file drops (`isIgnored` on `FileDropTarget`) do nothing while it is there; the design preview does the same. Compare mode comes first on the page, before the editor. Tests must look inside `comparedCanvas(page)`, since the editor's nodes are still in the page.
- Questions of the editor behind (revision conflict, leaving with unsaved changes) open over compare mode, and Escape then answers only them (`isMenuOrQuestionOpen` in `compare-mode.svelte`). A dialog added inside `[data-compare-mode]` does not count as one there: Escape would leave compare mode.
- The list (part 4), in `compare/`: `change-list-rows.ts` makes the rows from `Comparison.changes` and the window of rows drawn; `change-words.ts` says what a cell and a changed field read, for drawn rows only (`fieldWords` is typed so that a compared field without words does not compile); `change-list.svelte` draws them. Words are in `i18n/compare-list-messages.ts`, outside the first load. `Comparison` now also has `base`, `other` and `drawnIdOf`.
- `compare-mode.svelte` holds `view`, `isUnchangedShown`, the list's scroll position and the place the canvas goes to when it is shown again. The canvas stays mounted below the list, `inert` and `content-visibility: hidden` (with `inert` alone showing the list of 2,000 tables was a task of 90 ms and more), so Playwright does not see its nodes as visible then, with `isCovered` on `ReadOnlyCanvas` (only F6 and Ctrl/Cmd+S work then).
- How marks are drawn: `CanvasState.changeMarks` puts `data-change` on the shared card, row, line, group and note; the look is in `canvas-ui/change-marks.css`, loaded with compare mode only; the colors are `--change-added`, `--change-changed` and `--change-removed` in `theme.css`.
- The drawn document is `documentOfBothSides`, imported from `@dbtablesketch/file-format/both-sides` (and `knownDiagramParts` from `/known-parts`): through the package's index they would be in the first load.
- Known limits: below 15% zoom with 500 or more tables (Optimized view) a mark is only a color; a collapsed table shows its own mark but not its rows'.
- Tests: `version-compare.spec.ts` (static), `tests/server/version-compare.spec.ts`, `design-parity-version-compare.spec.ts` (bar and canvas of the online shop pair, both themes), compare mode on the real editor in `axe-every-screen.spec.ts`; steps in `version-compare-pages.ts`, and the core worker's in the new `core-worker-pages.ts`. Every core session has two workers, core and import, so the editor has two and four with compare mode open.
- Tests of the list: `change-list.test.ts` (every pair of part 1, through `compare-fixtures.ts`), `version-compare-list.spec.ts` (keyboard, stepping, 360 px, 2,000 tables), the list in the parity and axe specs. CodeQL flags a test that strips HTML tags with a regular expression; split the text at `<` instead, as `textOf` does. A row at the end of the list is in view to within a fraction of a pixel, so its test asks for 95%.
- Tests of the sides: `compare-side.test.ts`, `compared-pair.svelte.test.ts` (every pair of part 1 swapped), `version-compare-sides.spec.ts` in `tests/e2e/` and in `tests/server/`. The parity spec takes the tagged times out of the selectors, since the two pages tag at different times.
- Decisions: D1 to D17.
- Files: `features/shell/diagram-editor.svelte`, `features/version-history/` (`version-history-state.svelte.ts`, `version-page.svelte`, `version-bar.svelte`, `compare/`), `features/diagrams/` (`diagram-storage-controller.svelte.ts`, `file-drop-target.svelte`), `features/canvas/canvas-keyboard.ts`, `features/shell/region-cycle.ts`.
- Sizes: first load 207,138 of 210,000, all JavaScript 553,874 of 580,000; `core.wasm` 399,213 of 400,000 and `import.wasm` 818,291 of 820,000, both unchanged (no Rust changed).
- Open questions: none.
