# large-diagram-rendering Large diagram rendering: viewport, levels of detail, virtualized lists, the speed check (PF-01)

Delivers PF-01.1, PF-01.2, PF-01.3 and PF-01.5 for the 0.1.0 milestone: the UI renders only objects in view from the viewport subscription and patches the light index after open; three levels of detail switch at about 50% and 25% zoom (full tables, name plus key columns, name only); the tables panel, search results and issue list are virtualized (fewer than 100 rows in the DOM with 5,000 tables); the PF-01.4 speed check runs with the design preview's features in use and stays within budget at 500 and 2,000 tables. Much exists: PF-01.4 and PF-01.6 are ticked (`apps/web/tests/performance/`, the rectangles layer below 15%), the canvas has a name-only cut-off, the Tables list builds rows in `features/tables-panel/table-list-rows.ts`, and `canvas-speed.spec.ts` already has a PF-01.5 scenario (a lasso, 2,000 tables in groups with notes and hand-shaped lines). The canvas task of this batch: no other canvas task runs beside it.

The work is split into 4 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue large-diagram-rendering part N from docs/plans/tasks/large-diagram-rendering/README.md.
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
| Worktree | `worktrees/large-diagram-rendering` (the canvas task; runs beside the theme and keyboard tasks; independent, owner 2026-12-11) | 2026-12-11 |
| Branch | `feat/large-diagram-rendering` from `origin/develop` at `f4c3873`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#256] summary` (PF-01 is #256) | 2026-12-11 |
| Pull request | #591 (draft; part 4 marks it ready) | 2026-12-11 |
| CI | every part (the performance job runs on canvas changes) | 2026-12-11 |
| Issues | #256; part sub-issues #587 to #590 (label `part`) under #256, in the Parts table | 2026-12-11 |
| Criteria | PF-01.1, PF-01.2, PF-01.3, PF-01.5 in `docs/plans/acceptance/07-platform.md` (PF-01 at line 40) | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/large-diagram-rendering`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke; read the commit's own checks (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`) before writing that CI is green.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- The design preview (`/d/online-shop`) is the reference: the real canvas matches it in look and behavior at every zoom; where a criterion and the preview disagree, the preview wins: write it in `coverage.md` and take the recommended option, never change the preview.
- Budgets live in `performance-budgets.json` and are never raised to make a test pass (PF-03.2); a miss is a finding for the adviser.
- Do not touch the theme files, `commands/shortcuts.ts` or `components/info-tooltip.svelte` (other tasks change them now).
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2, PF-01.5 at 2,000 tables and PF-03.1 are known near-flakes: re-run them.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `coverage.md` | part 1 writes, parts 2 to 4 fill Result | One row per criterion part: `| Criterion | What it asks | What exists (path:line) | What the design preview does | Gap | Planned in | Result |` |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-audit.md` | opus | #587 | `coverage.md`: PF-01.1 (viewport subscription, light index sent once and patched), PF-01.2 (the zoom levels today on both pages), PF-01.3 (each list with 5,000 tables: rows in the DOM) and PF-01.5 (the scenario's features against the criterion's list) against the code and the preview, with the gaps |
| 2 | `part-02-viewport-and-detail.md` | opus | #588 | PF-01.1 and PF-01.2 gaps closed as the preview does them, with unit tests naming them |
| 3 | `part-03-virtualized-lists.md` | opus | #589 | PF-01.3: the tables panel, search results and issue list keep fewer than 100 rows in the DOM with 5,000 tables, with tests naming it |
| 4 | `part-04-speed-check-and-ready.md` | opus | #590 | PF-01.5's scenario with every preview feature the criterion lists, e2e tests naming PF-01.1 to PF-01.3, the CHANGELOG line if users see a change, every check green, the pull request ready |

The parts run one at a time, in order: 2 to 4 follow part 1's `coverage.md`.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11: `coverage.md`; gaps: the name-only level's look (Q1), the Issues panel, PF-01.5's enums, badges and drawings, the CI trigger)
- [x] Part 2 Viewport and detail (2026-12-11: unit tests naming PF-01.1 and PF-01.2; below 25% every table is the header card (D3); CI green on `a49e31c`, performance and parity too)
- [ ] Part 3 Virtualized lists (2026-12-11: the Issues panel windowed and tested, pushed; waiting for CI)
- [ ] Part 4 Speed check and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/large-diagram-rendering`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): all parts on Opus; the plan starts with an audit. Reason: canvas speed and preview parity (the owner's rule), and much of PF-01 exists.
- D3 (2026-12-11, part 1, assumed: the recommended option of Q1 in `coverage.md`; the adviser may ask the owner): below 25% the name-only level draws the preview's Table names only card (the `table-collapsed` node, header height) instead of the compact card; stubs keep the compact card. Reason: the preview has no zoom levels; the keys level already draws its Keys only card, so every level becomes a preview form (the preview wins).
- D4 (2026-12-11, part 1, assumed, Q2): the Issues panel is windowed with the Tables list's own helpers (`table-list-rows.ts`), generalized, not `virtua`. Reason: no new dependency, and the Tables list already meets PF-01.3 that way.
- D5 (2026-12-11, part 1, assumed, Q3): presentation drawings come into PF-01.5 as a third scenario per table count, in presentation mode with drawings, panned with the presentation pan tool. Reason: presentation mode is read-only, so it cannot share the lasso scenario.
- D6 (2026-12-11, adviser, part 2's open question): at the name-only level the rectangles layer below 15% (PF-01.6, `table-rectangles-layer.svelte`, fed `index.tables` in `canvas-view.svelte`) draws each table at the header height, so crossing 15% keeps the same shapes; done in part 4. Reason: the recommended option; the design preview never switches to rectangles, so the real canvas keeps its header form across the cut-off.
- D7 (2026-12-11, part 3): the Issues panel draws every card up to 80 issues and windows longer lists (`issuesDrawnWhole`, `features/issues/issues-window.ts`). Reason: windowing every list broke DB-14.2 (real, preview and its parity comparison), which count all 40 or more issues of the online shop in MySQL and scroll a far one into view; a diagram's usual issues stay whole (find in page works) and a list of 80 is still under PF-01.3's 100 rows.

## Handoff

Each part replaces this section when it ends.

- Done: part 2, in `a186d0b` (tests) and `a49e31c` (D3). Unit tests: `features/canvas/canvas-geometry.test.ts` "PF-01.2 the level of detail is full from 50%, keys from 25% and name only below"; `features/canvas/flow-elements.test.ts` "PF-01.2 the keys level keeps only the key columns, at the height of the header and those rows" and "PF-01.2 below 25% every table is drawn as its header with its name, as the preview's Table names only"; `state/core-session.svelte.test.ts` "PF-01.1 the light index is asked for once on open and then patched by every change, undo and redo"; `state/render-cache.svelte.test.ts` "PF-01.1 the cache holds only the viewport.set answer for its rectangle, and a change outside it adds nothing". D3: `flow-elements.ts` maps the `compact` level to `table-collapsed` (stubs stay `table-compact`), so lines meet the header and group regions follow it; the minimap bounds follow the header at that level (`diagram-canvas.svelte` `isNameOnlyLevel`). CI on `a49e31c`: every check passed (performance, parity 1/2 and 2/2, e2e app 1 to 3, CodeQL). `coverage.md` Result filled for the five PF-01.1 and PF-01.2 rows.
- Left: part 3 (the Issues panel windowed, D4, with a many-issues generator option), part 4 (PF-01.5 enums, badges and presentation drawings, D5; the `changes.ts` trigger; `e2e/canvas-large-diagram.spec.ts` for PF-01.1 to PF-01.3, including the node forms at 100%, 33% and 10%: below 25% the nodes are now `.svelte-flow__node-table-collapsed` with `data-collapsed="true"`; the parity comparison below 25%; the CHANGELOG line, since users see the new name-only look).
- Decisions: none new (D3 carried out as written).
- Files: `apps/web/src/lib/features/canvas/{flow-elements.ts,flow-elements.test.ts,canvas-geometry.test.ts,diagram-canvas.svelte,nodes/table-collapsed-node.svelte,nodes/table-compact-node.svelte}`, `apps/web/src/lib/state/{core-session.svelte.test.ts,render-cache.svelte.test.ts}`, `coverage.md`, this README.
- Open questions: answered by the adviser as D6. Was: the rectangles drawing below 15% with 500 or more tables in view (PF-01.6, `table-rectangles-layer.svelte`, fed `index.tables` in `canvas-view.svelte`) still draws each table at its full height, so crossing 15% switches from header cards to full-height rectangles (Table names only had the same jump before this part). Recommended: feed it the header height at the name-only level in part 4 (`h: tableHeaderHeight`), or accept it as the rectangles' own form. Locally, `core-worker.test.ts`, `ts-core.test.ts`, `diagram-storage-controller.svelte.test.ts` and `make-diagram-copy.test.ts` timed out on the busy laptop (30 s and 5 s limits); they pass in CI's `js` job.
