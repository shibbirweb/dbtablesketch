# large-diagram-rendering Large diagram rendering: viewport, levels of detail, virtualized lists, the speed check (PF-01)

Delivers PF-01.1, PF-01.2, PF-01.3 and PF-01.5 for the 0.1.0 milestone: the UI renders only objects in view from the viewport subscription and patches the light index after open; three levels of detail switch at about 50% and 25% zoom (full tables, name plus key columns, name only); the tables panel, search results and issue list are virtualized (fewer than 100 rows in the DOM with 5,000 tables); the PF-01.4 speed check runs with the design preview's features in use and stays within budget at 500 and 2,000 tables. Much exists: PF-01.4 and PF-01.6 are ticked (`apps/web/tests/performance/`, the rectangles layer below 15%), the canvas has a name-only cut-off, the Tables list builds rows in `features/tables-panel/table-list-rows.ts`, and `canvas-speed.spec.ts` already has a PF-01.5 scenario (a lasso, 2,000 tables in groups with notes and hand-shaped lines). The canvas task of this batch: no other canvas task runs beside it.

The work is split into 5 short parts. Run each part in its own new session so the context stays small.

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
| Pull request | #591 (draft; part 5 marks it ready) | 2026-12-11 |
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
| 5 | `part-05-cheap-line-ends-and-ready.md` | opus | #606 | D8's line ends and labels below 25% made cheap, so the 2,000 table PF-01.5 scenarios keep the 50 ms long-task budget at 15%, re-measured on CI; the pull request ready |

The parts run one at a time, in order: 2 to 4 follow part 1's `coverage.md`.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Audit (2026-12-11: `coverage.md`; gaps: the name-only level's look (Q1), the Issues panel, PF-01.5's enums, badges and drawings, the CI trigger)
- [x] Part 2 Viewport and detail (2026-12-11: unit tests naming PF-01.1 and PF-01.2; below 25% every table is the header card (D3); CI green on `a49e31c`, performance and parity too)
- [x] Part 3 Virtualized lists (2026-12-11: above 80 issues the Issues panel draws only the cards in view (D4, D7), through the window shared with the Tables list; unit and e2e tests naming PF-01.3; CI green on `7f4dfaf`, performance and parity too)
- [x] Part 4 Speed check and ready (2026-12-11: everything but the speed of D8's line ends at 2,000 tables, which moves to part 5 by D10)
- [x] Part 5 Cheap line ends and ready (2026-12-11: below 25% lines keep their ends and labels under 500 lines built (D12); the 2,000 table PF-01.5 scenarios at 15% within budget on CI on `672e4e4`; every check green; the pull request ready)

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/large-diagram-rendering`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): all parts on Opus; the plan starts with an audit. Reason: canvas speed and preview parity (the owner's rule), and much of PF-01 exists.
- D3 (2026-12-11, part 1, assumed: the recommended option of Q1 in `coverage.md`; the adviser may ask the owner): below 25% the name-only level draws the preview's Table names only card (the `table-collapsed` node, header height) instead of the compact card; stubs keep the compact card. Reason: the preview has no zoom levels; the keys level already draws its Keys only card, so every level becomes a preview form (the preview wins).
- D4 (2026-12-11, part 1, assumed, Q2): the Issues panel is windowed with the Tables list's own helpers (`table-list-rows.ts`), generalized, not `virtua`. Reason: no new dependency, and the Tables list already meets PF-01.3 that way.
- D5 (2026-12-11, part 1, assumed, Q3): presentation drawings come into PF-01.5 as a third scenario per table count, in presentation mode with drawings, panned with the presentation pan tool. Reason: presentation mode is read-only, so it cannot share the lasso scenario.
- D6 (2026-12-11, adviser, part 2's open question): at the name-only level the rectangles layer below 15% (PF-01.6, `table-rectangles-layer.svelte`, fed `index.tables` in `canvas-view.svelte`) draws each table at the header height, so crossing 15% keeps the same shapes; done in part 4. Reason: the recommended option; the design preview never switches to rectangles, so the real canvas keeps its header form across the cut-off.
- D7 (2026-12-11, part 3): the Issues panel draws every card up to 80 issues and windows longer lists (`issuesDrawnWhole`, `features/issues/issues-window.ts`). Reason: windowing every list broke DB-14.2 (real, preview and its parity comparison), which count all 40 or more issues of the online shop in MySQL and scroll a far one into view; a diagram's usual issues stay whole (find in page works) and a list of 80 is still under PF-01.3's 100 rows.
- D8 (2026-12-11, part 4, the recommended option, the preview wins): below 25% every line keeps its ends and label, as the preview's Table names only draws them, and only its hit area stays left out (`isPickable`, the PF-01.4 speed choice). Reason: the parity comparison at 10% (first run on `1b2d6de`) differed from the preview only where lines meet the tables: the real canvas left out the line ends at the name-only level (`showsEnds`, a rule from when that level drew its own compact card). No criterion asked for it, and D3 made the level the preview's form.
- D9 (2026-12-11, part 4, assumed: the recommended option; the adviser may ask the owner, as for the owner-approved group corners at 50%): at the name-only level, where two or more lines end on one table, up to 2 pixels may differ in a square of 3 px each way at each side of its header (`acceptedLineEndPixels`, `acceptedSharedLineEndAreas` in `e2e/design-parity-pages.ts`). Reason: after D8, CI on `db87077` left 1 or 2 pixels per object in the online shop, all at the point where three lines meet on `orders`'s header (preview (173,188,195), real (170,182,190)): the preview draws every line in one SVG and the real canvas each line in its own, so Chrome blends the overlapping 70% strokes with different rounding; the Blog matched exactly. The other options: give the real canvas one SVG for every line (a large change to the edges, out of this task), or leave the comparison red.
- D10 (2026-12-11, adviser, part 4's options, (a) recommended): keep D8 (the preview wins) and add part 5 on Opus to make the name-only line ends and labels cheap (for example every line's end markers and end labels below 25% drawn as one shared SVG path or one canvas layer, or labels left out when the lines in view pass a count, as PF-01.6 does for tables), then re-measure; no budget is raised. Reason: preview parity and the speed budgets both hold; revert D8 only if part 5 cannot reach the budget, and then the owner decides.
- D11 (2026-12-11, adviser): D9 is accepted (2 pixels allowed where two or more lines end on one table at the name-only level). The owner may change it.
- D12 (2026-12-11, part 5, D10's count option): below 25% lines keep their ends and labels (D8) while fewer than 500 lines are built around the view (`lineEndsLeftOutFromLinesDrawn` in `canvas-geometry.ts` and `performance-budgets.json`, `areLineEndsDrawn`, the edge's `showsEnds`); from 500 they are drawn without them, as the tables become rectangles from 500 in view (PF-01.6). Reason: with the diagram's default crow's foot notation every line mounts two to four more SVG shapes (two marks, a circle on each optional end) as it enters the view, and the 2,000 table pans at 15% mount hundreds of lines (478 and 777 in view, the core's answer around the view is larger); the measured miss came only from those shapes (no long tasks before D8). The parity comparison at 10% (the online shop and the Blog, far under 500 lines) keeps every end. The count is the line count the build already has, so it changes only with a new answer from the core, never per frame. One shared SVG path per marker kind was weighed and left out: it halves the shapes at most and would change how overlapping strokes blend, against D9's 2 pixels.

## Handoff

Each part replaces this section when it ends.

- Done: every part. Final summary for the fold: PF-01.1 (viewport subscription, the light index patched after open), PF-01.2 (full from 50%, keys from 25%, the preview's Table names only card below, D3; lines keep their ends and labels below 25%, D8, under 500 lines built, D12), PF-01.3 (the Tables list and, above 80 issues, the Issues panel draw only the rows in view, D4, D7) and PF-01.5 (lasso and presentation scenarios with groups, notes, hand-shaped lines, enums, badges and drawings, D5) have unit and e2e tests naming them; the rectangles below 15% are drawn at header height (D6); the name-only parity comparison `e2e/design-parity-large-diagram.spec.ts` passes with D9 (accepted, D11). Part 5: `lineEndsLeftOutFromLinesDrawn` (500) and `areLineEndsDrawn` in `canvas-geometry.ts`, the same number in `performance-budgets.json` (no budget changed) with a unit test, `showsEnds` on the edge data (`flow-elements.ts`, `edges/relationship-edge.svelte`), the label following it; the CHANGELOG line says so.
- Finding (part 5, step 1, from CI's numbers; no local profiling): the cost was D8's crow's foot ends (the session's default notation, `core-session.svelte.ts:67`): two mark paths and a circle per optional end for every line entering the view or restyled by the lasso.
- Measured on CI on `672e4e4` (every check green, performance, parity, CodeQL included): 2,000 tables at 15%: PF-01.4 pan 0.9% dropped, no long tasks; lasso 3.6% dropped, no long tasks (18.7% and 57 ms before part 5); presentation 1.8% with one 51 ms task, then 2.3% and no long tasks on the second attempt (the spec allows two; before D8 it had one 59 ms task on its first attempt too, so it stays a near-flake). Every 500 table scenario 0.0% dropped.
- Left: for the adviser: check, close #606, merge #591 once every check on the head commit passes, fold, archive. The pull request is marked ready.
- Decisions: D12 (part 5).
- Files: `apps/web/src/lib/features/canvas/{canvas-geometry.ts,canvas-geometry.test.ts,flow-elements.ts,flow-elements.test.ts,edges/relationship-edge.svelte}`, `performance-budgets.json`, `CHANGELOG.md`, `coverage.md`, this README.
- Open questions: none.
