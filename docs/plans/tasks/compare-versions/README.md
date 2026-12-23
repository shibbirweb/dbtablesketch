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
- [ ] Part 2 Compare mode in the design preview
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

## Handoff

- Done: part 1. `diff` answers in the Rust core (`crates/dbtablesketch-core/src/tools/document_diff.rs`) and the TypeScript core (`apps/web/src/lib/core/ts-core/document-diff.ts`), the same on the eleven pairs in `packages/core-protocol/fixtures/document-diff/`, also from `core.wasm` in its worker. The answer is described under Tools in `docs/plans/09-core-interface.md`; its types are `DiffResult`, `DiffObject`, `DiffChangedObject`, `DiffFieldChange` and `DiffObjectKind`.
- Checked by the adviser on 2026-12-24: every check on `d4ea54dc` passed.
- Left: parts 2 to 5.
- For part 2: draw the pair `online-shop.base.dbts.json` and `online-shop.other.dbts.json`. It has 14 added, 12 changed and 10 removed objects, with the new ones on free places. D8 says what the bar counts (an added table's columns are in `added` too; leave them out by their `table_id`) and what a table with empty `changes` is. `column_order` marks the table, not a column's row; a changed `group_id` is a real change, listed on the table.
- For parts 2 and 3: `readDiagramFile` gives a newer app's document with fields this version does not know; `knownDiagramParts` (`packages/file-format`) leaves them out, as the core does before it compares.
- For part 4: `changes` can name any field of an object but `id` and layout; `records` holds whole sample data, `schema_id`, `group_id` and `enum_id` in a type hold ids to look up in the document of that side.
- Decisions: D1 to D8.
- Files: the two `diff` implementations above with `document_diff_fixtures.rs`, `document-diff-fixtures.test.ts` and `document-diff-equal-results.test.ts`, `conformance/checks/diff-checks.ts` (its two checks are listed in the harness's `passing-checks.txt`), `packages/file-format/src/known-parts.ts`, `require_bytes` in `protocol/bytes.rs` (shared by `open`, `import.parse` and `diff`).
- The slow `CR-02.1` test: each of its 124 checks started a worker that compiled the file format's schema again. The suite now runs in one worker with a new core behind a port of its own for each check (`core-worker.ts`): 8 s became 0.3 s on the laptop, no check dropped.
- Sizes: with the DBML import merged in from `develop`, `core.wasm` is 399,213 of 400,000 bytes (787 left; `diff` itself costs 2,090, measured before the merge) and `import.wasm` 818,291. JavaScript: first load 206,565 of 210,000 and all 529,732 of 580,000; nothing of `diff` is in it yet.
- Open questions: none.
