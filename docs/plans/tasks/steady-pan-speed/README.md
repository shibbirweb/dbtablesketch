# steady-pan-speed A steady pan at 2,000 tables zoomed out (#617)

Makes the required speed checks PF-01.4 and PF-01.5 pass on every CI run at 2,000 tables at 15%, with no task over 50 ms and the dropped frame share within budget, without raising any budget. Today they miss on most runs: on `develop`'s head `a3d4815` the performance job failed three attempts (22 to 32% dropped, tasks up to 115 ms on a slow runner; on the best one only presenting 2,000 tables, 3 tasks up to 65 ms), and `2a6fa68`, before #614, already had a 52 ms task. The archived `canvas-pixel-parity` part 6 found the cause (D9, `coverage.md` P1): each long task is one input and render frame in which Svelte Flow (`onlyRenderVisibleElements`) mounts or unmounts the row of tables and lines crossing the view's edge, on top of a 30 to 45 ms frame at about 800 tables (script, paint, layer update, style and layout, garbage collection). Three small fixes were worse (a layer for the viewport while panning, a wider mount margin, mounting a few per frame). This task lowers the cost of each mounted table and line at the name-only level (below 25%), and of each frame, keeping the design preview parity.

The work is split into 4 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue steady-pan-speed part N from docs/plans/tasks/steady-pan-speed/README.md.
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
| Worktree | `worktrees/steady-pan-speed` (a canvas task; the only feature worktree) | 2026-12-11 |
| Branch | `fix/steady-pan-speed` from `origin/develop` at `a3d4815`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#617] summary` | 2026-12-11 |
| Pull request | #623 (draft; part 4 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #617; part sub-issues #619 to #622 (label `part`) under #617, in the Parts table | 2026-12-11 |
| Criteria | PF-01.4 and PF-01.5 in `docs/plans/acceptance/07-platform.md` (lines 47 and 48, both ticked: this task makes their check steady); the budgets in `performance-budgets.json` (`canvas`); the parity rules in `docs/plans/11-ui-architecture.md`, Design preview parity | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/steady-pan-speed`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke; read the commit's own checks (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`, 29 runs) before writing that CI is green.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Never raise or loosen anything in `performance-budgets.json` (`longestTaskMilliseconds`, the dropped frame shares, `attemptsPerScenario`, the rectangle and line end counts), never skip or shorten a scenario, never exclude a measured stroke. `git diff origin/develop -- performance-budgets.json` stays empty. A measurement change is allowed only when it measures the same pan more truly, and goes in Decisions with its reason.
- The design preview (`/d/online-shop`) is the reference: what users see at every zoom stays the same, and the parity shards (`e2e (parity 1/2)`, `e2e (parity 2/2)`, among them the name-only comparison at 10% and the 25% level) stay green with no looser threshold. Where a cheaper element would change pixels, keep the pixels or record a question with a recommended option for the adviser. Never change the preview.
- Every change is measured on CI before it is kept: push, read the `performance` job's lines for 2,000 tables at 15% (dropped share, long tasks, the long frames and their scripts that `canvas-speed-pages.ts` prints), and revert a change that does not help. Record each measurement in `findings.md` with the commit and the run id.
- Never run Playwright or the performance suite locally; CI runs them. RL-09.2 is a known near-flake: re-run it once.
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `findings.md` | part 1 writes, parts 2 to 4 add rows | What each mounted name-only table and line below 25% costs (elements, component work, paint), the base frame at about 800 tables split by kind of work, the ranked candidates with their parity effect: `| ID | What | Evidence (commit, run, numbers) | Expected saving | Parity effect | Planned in | Result |`, then "For part 2", "For part 3" and questions |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-measure.md` | opus | #619 | `findings.md`: the cost of each mounted name-only table and line and of the base frame, from the markup and one CI diagnosis run, and the ranked candidates for parts 2 and 3 |
| 2 | `part-02-cheaper-tables.md` | opus | #620 | The name-only table at below 25% mounts and paints less (findings' table candidates), measured on CI, pixels unchanged |
| 3 | `part-03-cheaper-lines.md` | opus | #621 | Lines below 25% mount and paint less (findings' line candidates), measured on CI, pixels unchanged |
| 4 | `part-04-steady.md` | opus | #622 | The `performance` job passes on 3 runs of the head commit with no task over 50 ms at 2,000 tables, every check green, the CHANGELOG line, the pull request ready |

The parts run one at a time, in order. The adviser may move candidates between parts 2 and 3 in their Code sections.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Measure (2026-12-11: `findings.md` F1 to F15, candidates C1 to C9, Q1 and Q2)
- [x] Part 2 Cheaper tables (2026-12-11: C5, C2, C4, C3 kept, C6 not applied; F17)
- [ ] Part 3 Cheaper lines (2026-12-11: stopped after step 6; C1 and C8 kept and measured, C7 open: see Handoff)
- [ ] Part 4 Steady

## Decisions

- D1 (2026-12-11): every part commits and pushes to `fix/steady-pan-speed`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): all parts on Opus; the plan starts with a measurement. Reason: canvas speed and preview parity (the owner's rule); part 6 of `canvas-pixel-parity` showed small guesses can make it worse.
- D3 (2026-12-11, adviser): no budget raised, nothing in `performance-budgets.json` changed, the look unchanged. Reason: the owner (CV-19 Q6 and earlier): make it faster or measure it steadier, never raise a budget; the preview wins.
- D4 (2026-12-11, adviser, Q1, recommended (a); the owner may change it): the lean name-only card (C2) is the collapsed form of the shared `TableCard` in `features/canvas-ui/table-card/`, which both canvases render; its markup may change, its pixels may not, and the parity shards stay green with no looser threshold. Reason: the real canvas is built from the preview's own components (CV-19), and one component keeps the comparison honest.
- D5 (2026-12-11, adviser, Q2, recommended (a)): with C1 the plain lines layer gives its line count as `data-drawn-lines`, read by the speed tests where there are no Svelte Flow edges, as `countDrawnTables` reads `data-drawn-tables`. Reason: it counts the same lines, so it measures the same pan.

## Handoff

- In progress (part 3, C7): the `performance` job runs with `CANVAS_PROFILE=1` for one diagnosis run; turn it off again before part 3 ends.
- Stopped: part 3 after Code step 6, not ticked. C1 and C8 are kept and measured (`findings.md` C1, C8). C7 is open: it is needed after all, since a 2,000 table scenario still has a long task on some runs (below). Continue part 3 in a new session with C7 only (Code step 7).
- Done: part 3, C1 and C8 only. C1 (`6ecf041`): below 25% from 500 lines built, a line that is not highlighted and whose tables no gesture holds is a `PlainLine` (`flow-elements.ts`; `plainLinePath` gives the edge's route, worked out when first drawn) drawn by `plain-lines-layer.svelte` as one path in Svelte Flow's back layer, only near the view; a selected line, a selected table's lines and the lines of a group being moved stay edges (`updateSelection` moves lines both ways; `showLinesOfHeldTablesAsEdges` in `canvas-view.svelte`). 1.0 element a line; 448/498/826 tables mounted at 2,000 tables at 15% (507/547/829 before). C8 (`739cc71`): Svelte Flow's `visible` gives the same object when the same nodes and edges are visible. The e2e shards (new `canvas-plain-lines.spec.ts`) and both parity shards passed on every commit of part 3.
- Runs of this code (2,000 tables at 15%, untraced; pan, lasso, presenting dropped): `739cc71` 0.5%, 1.8%, 0.5%, no long task (29 of 29 green); its re-run 8.8%, 15.9%, 5.8%, no long task (failed only PF-03.1 import, 1,067 ms); `4907d0f` 4.8%, lasso one 51 ms task on the first attempt and none on the second, 4.7% (29 of 29 green); `e812133` (job 150152488859) 6.6%, 12.1%, presenting failed both attempts with one 52 ms task (7.6%, 8.8%; the long frame `onmousemove` 15 ms, render and style and layout 15 ms, the rest after it). So the lasso and presenting pans at 15% are at the edge on slower runners.
- Left: part 3 step 7, C7: turn on `CANVAS_PROFILE=1` in the `performance` job for one run (as `e8fee69` and `e2c169d` did; off again since `625e7bb`), read the presenting 2,000 at 15% long tasks' split (Paint, Layerize, hit test, style, script) and `busiestFunctionsOf`, then turn it off. Suspects to check against the lasso pan (498 tables): presenting mounts 826 tables (the panels are hidden, so the view is wider and each pan step mounts a longer row); the `**:cursor-*!` class on the container (`presentationCursor`, every descendant restyled with `!important`); `.is-presenting .svelte-flow__viewport *` (`pointer-events: none` on every element); the drawings layer. One commit per change, measured, reverted if it does not help; the look while presenting stays the same. Then fill C7's Result, tick part 3, rewrite this Handoff. Then part 4.
- Decisions: D1 to D5; none new. D5 is in `canvas-speed-pages.ts` (`countDrawnLines`: edges plus the layer's `data-drawn-lines`; `countDrawnElements` counts the layer's paths under the lines).
- Files: `apps/web/src/lib/features/canvas/plain-lines-layer.svelte` (new), `canvas-view.svelte` (`plainLines`, `reusablePlainLines`, `withChanged`, `showLinesOfHeldTablesAsEdges`, the layer in `SvelteFlow`), `flow-elements.ts` (`PlainLine`, `plainLineFor`, `plainLinePath`, `isPlainLine`, `drawsPlainLines`, `SelectionUpdate` with `plainLines`, `removedEdgeIds`, `removedPlainLineIds`), `flow-elements.test.ts` (5 new PF-01.5 tests, the 500 line test updated), `apps/web/tests/e2e/canvas-plain-lines.spec.ts` (new), `apps/web/tests/performance/canvas-speed-pages.ts`, `patches/@xyflow%2Fsvelte@2.0.3.patch` (the `initial-store` hunk: `hasSameEntries`, `_prevVisible`), `findings.md`.
- Open questions: none.
- Known: `bun patch --commit` adds a `.bun-tag-*` file entry to the patch; take it out by hand. The `website build` job on `e812133` failed installing (exit code 100) and was re-run. No CHANGELOG line yet (part 4 writes it).
