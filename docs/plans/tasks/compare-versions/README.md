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

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/compare-versions` | 2026-12-24 |
| Branch | `feat/compare-versions` from `origin/develop` at `3c898633`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#157] summary` | 2026-12-24 |
| Pull request | #956 (draft; part 5 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #157 (VH-05), with #160 (VH-08); part sub-issues #951 to #955 (label `part`) | 2026-12-24 |
| Criteria | VH-05.1 to VH-05.4, VH-08.1 to VH-08.3, VH-02.3, VH-03.1 (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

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

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-difference-of-two-documents.md` | opus | #951 | `diff` in both cores, on fixture pairs with their expected answer (VH-05.1) |
| 2 | `part-02-compare-mode-in-the-design-preview.md` | opus | #952 | The colors, the legend and the bar, drawn on the online shop pair from shared components (VH-05.2) |
| 3 | `part-03-compare-mode-in-the-editor.md` | opus | #953 | Compare with current from the version's menu and page, stepping, leaving (VH-05.2 to VH-05.4, VH-02.3, VH-03.1) |
| 4 | `part-04-the-changes-as-a-list.md` | opus | #954 | Canvas and List, two columns, Show unchanged (VH-08.1, VH-08.3) |
| 5 | `part-05-choosing-both-sides.md` | opus | #955 | Two selectors and Swap; CHANGELOG and the pull request ready (VH-08.2) |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 The difference of two documents
- [ ] Part 2 Compare mode in the design preview (built and tested; blocked on the Docker image budget, see Handoff)
- [ ] Part 3 Compare mode in the editor
- [ ] Part 4 The changes as a list
- [ ] Part 5 Choosing both sides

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

## Handoff

- Done: part 1 (`diff` in both cores, checked by the adviser) and part 2. The design preview has compare mode: Compare with current in a version's menu and on its page (`/d/online-shop?compare=<version id>`) opens the online shop pair (9 added, 9 changed, 6 removed), whichever version is chosen and whatever was edited.
- Checks: on `ae7dfeaf` all 60 finished with none failed (CodeQL and the end-to-end shards too). On `dbc5a8bf`, which changes only this file, `docker image` failed on its size.
- Left: parts 3 to 5.
- The Docker image does not reliably fit its budget of 17,670,000 bytes. Its size differs between builds of the same sources: 17,669,561 on `ae7dfeaf`, 17,673,086 on `dbc5a8bf`. It was 17,663,548 before this part. Making the preview's pair from its own sample (`preview-comparison.ts`, a test holds it equal to the fixtures) already saved 5,642 bytes of JavaScript.
- For part 3, what is ready: `compare/compare-mode.svelte` is the whole screen (its own core session, `diff`, the drawn document, bar, stepping round at the ends, Escape, a message when it fails). It takes `baseName`, `otherName`, `readSides` (the two files' bytes, older first) and `onExit`, so the editor only has to give those and hide what is behind it. `preview-editor.svelte` shows how: `fixed inset-0` over an `invisible` editor whose key handler returns early, and focus back on the version's row. Load it with `loadCompareMode()`.
- For part 3, what is left: `onCompare` on the real `HistoryPanel` (no callback, no menu item), `isCompareOffered` on `VersionPage` (the route gives it for samples only; drop the prop once both editors compare) and `compareSearchParameter` in `diagram-editor.svelte`. In the design preview the first-visit question waits until compare mode is left; the real editor needs the same.
- For part 3's pixel comparison: both pages draw compare mode with the same component and the real canvas.
- For part 4: `compareSides` (`compare/compare-marks.ts`) gives `document`, `marks`, `changes`, `counts`, `placeOf` and `describe`; the list should read `changes`. `ReadOnlyCanvas.locate(place)` shows one. There is no `compare-state.svelte.ts`: the state is in `compare-mode.svelte`. `changes` in the answer can name any field of an object but `id` and layout; `records` holds whole sample data, and `schema_id`, `group_id` and a type's `enum_id` hold ids to look up in the document of that side.
- How marks are drawn: `CanvasState.changeMarks` (`changeOf`, `colorOf`) puts `data-change` on the shared card, row, line, group and note; the look is in `canvas-ui/change-marks.css`, loaded with compare mode only; the colors are `--change-added`, `--change-changed` and `--change-removed` in `theme.css`, their contrast proven in `theme-contrast.test.ts`.
- The drawn document is `documentOfBothSides` in `packages/file-format/src/both-sides.ts`, imported from `@dbtablesketch/file-format/both-sides` (and `knownDiagramParts` from `/known-parts`): through the package's index they would be in the first load.
- Known limits: below 15% zoom with 500 or more tables (Optimized view) tables are plain rectangles, where a mark is only a color; the counts, the steps and the list say the same in words. A collapsed table shows its own mark but not its rows'.
- Decisions: D1 to D11.
- Files: `features/version-history/compare/` (`compare-mode.svelte`, `compare-bar.svelte`, `compare-marks.ts`, `load-compare-mode.ts`), `canvas-ui/change-marks.ts` and `.css`, `packages/file-format/src/both-sides.ts`, `design-preview/preview-comparison.ts`; end-to-end `version-compare-preview.spec.ts` with its steps in `version-compare-pages.ts`, and compare mode in `axe-every-screen.spec.ts`.
- Sizes: first load 207,152 of 210,000 (about 600 more than before this part, 2,848 left), all JavaScript 538,587 of 580,000; `core.wasm` 399,213 of 400,000 and `import.wasm` 818,291 of 820,000, both unchanged.
- Open questions: part 2 is blocked on the Docker image budget. Raise it (to 17,700,000, for example, which leaves room for parts 3 to 5 and for the difference between builds), or free that room outside this task first? The plan says budgets are never raised, so the owner or the adviser decides. Nothing else of part 2 is left.
