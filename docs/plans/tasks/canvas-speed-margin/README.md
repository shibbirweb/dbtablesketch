# canvas-speed-margin PF-01.5 at 2,000 tables passes the performance job on the first attempt (#694)

The `performance` job in CI failed on 28 of 105 first attempts from 2026-12-11 19:00 to 2026-12-12 23:00 UTC, on every branch and on `develop`, almost always on the two PF-01.5 scenarios at 2,000 tables (`apps/web/tests/performance/canvas-speed.spec.ts`: the lasso then pan, and the presentation pan) at 15% zoom: long tasks of 50 to 80 ms and up to 24.6% dropped frames (budgets: no task over 50 ms, at most 20% dropped at 2,000 tables, two attempts per scenario, `performance-budgets.json`). The failures are spread over the whole window, so the margin is thin rather than one merge having broken it. At 15% the canvas still draws table nodes (rectangles start below 15%, PF-01.6), so the 15% pass with 2,000 tables in groups, notes, hand-shaped lines, enums, badges and a selection is the heaviest case.

This task finds where the long tasks and dropped frames at 15% come from, fixes the cause in the canvas without changing what it shows (the design preview parity tests stay green), and proves the job passes first time repeatedly. Budgets change only with a measured reason recorded as a Decision, never to make a failure pass.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue canvas-speed-margin part N from docs/plans/tasks/canvas-speed-margin/README.md.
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
| Worktree | `worktrees/canvas-speed-margin` (the only feature worktree) | 2026-12-13 |
| Branch | `fix/canvas-speed-margin` from `origin/develop` at `ec87300`; each part pulls it first | 2026-12-13 |
| Commits | `<type>:[#694] summary` (`fix:` for canvas code, `test:` for tests, `ci:` for the workflow, `docs:` for the plan and findings) | 2026-12-13 |
| Pull request | #700 (draft; part 3 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #694 (the bug); part sub-issues #697 to #699 (label `part`) | 2026-12-13 |
| Criteria | PF-01.4, PF-01.5 (ticked; this task keeps them passing), CV-19 parity (unchanged) | 2026-12-13 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/canvas-speed-margin`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (29) before writing that CI is green.
- Never run Playwright locally (the laptop hangs): performance and e2e run only in CI. Measure with CI runs, their logs and artifacts.
- The canvas looks and behaves exactly as the design preview (`/d/online-shop`); the pixel comparisons (`design-parity*.spec.ts`) and behavior tests must stay green. Never change the preview.
- Budgets in `performance-budgets.json` change only with a measured reason recorded as a Decision; the PF-01.6 rectangle cut-off (below 15%) is a criterion and changes only through the criterion first.
- Every user-visible speed change adds a line under `## [Unreleased]` in `CHANGELOG.md`.
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/canvas-speed-margin/`.

## Shared result files

- `docs/plans/tasks/canvas-speed-margin/findings.md`: what the traces show (part 1), what changed and the measured effect (parts 2 and 3).

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-measure.md` | opus | #697 | A Chromium trace of the 2,000-table scenarios at 15% saved as a CI artifact, the performance job run several times on the branch, and `findings.md` naming the long tasks and dropped frames by cause |
| 2 | `part-02-fix.md` | opus | #698 | The canvas change(s) for the causes part 1 found, with the parity and behavior tests green |
| 3 | `part-03-per-frame-repaint.md` | opus | #701 | The full-document repaint on every pan frame found (traced variants) and moved to layers that only move, with every compared pixel unchanged |
| 4 | `part-04-no-mounting-while-panning.md` | opus | #702 | A pan inside the area the core answered for changes no DOM (Svelte Flow's per-frame culling off or replaced), so the per-frame `Layerize` stops; every compared pixel unchanged |
| 5 | `part-05-nodes-placed-without-transforms.md` | opus | #703 | Svelte Flow places each node with `left` and `top` instead of its own transform (our `@xyflow/svelte` patch), so the per-frame `Layerize` stops walking a transform per table; every compared pixel and behavior unchanged |
| 6 | `part-06-prove-margin.md` | opus | #699 | The performance job passing first time on repeated runs with the measured margin in `findings.md`; the pull request ready |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 Measure (2026-12-13: five CI runs with traces; causes ranked in findings.md M4)
- [x] Part 2 Fix (ended without a fix 2026-12-13, adviser re-planned in D7: Code step 1 made 35% worse and was removed, D5; step 2 had no clear effect, D6; the 2,000-table pans at 15% still missed in two of four runs; findings M5)
- [x] Part 3 Stop the per-frame repaint (done as far as its plan went 2026-12-13: the grid and minimap repaints are gone and Commit fell by half or more, findings M6; the per-frame `Layerize` stays, and on the slowest runner measured the lasso and presentation pans at 15% still missed, attempt 2 of 3; the rest goes to part 4, D9)
- [x] Part 4 No mounting and unmounting on every pan frame (ended without a canvas change, adviser re-planned in D13; blocked 2026-12-13: Options A and B measured and dropped, D10 and D11; the remaining cause is the per-node transforms, findings M7 attempt 5; the next step is outside this part's plan, D12)
- [ ] Part 5 Place the nodes without a transform each
- [ ] Part 6 Prove the margin

## Decisions

- D1 (2026-12-13, adviser): measure on CI before changing code, since the laptop does not run Playwright and the failures are about the CI runners' margin. Reason: a fix without a trace would guess.
- D2 (2026-12-13, adviser): every part on Opus. Reason: canvas speed is subtle and must not change what the canvas shows.
- D3 (2026-12-13, part 1): the performance build emits hidden source maps (`bun run build --sourcemap hidden` in `playwright.performance.config.ts`) and the `performance` job uploads them with `performance-results`. Reason: a local macOS build gives different chunk names than CI's (`3.Cj7zuI9C.js` against `3.DnRzk-_W.js`), so only CI's own maps can read its traces; hidden maps add no comment to the scripts and leave their names and bytes as shipped (checked locally: the same chunk names with and without).
- D4 (2026-12-13, part 1): the trace comes from one more measurement after the budgeted attempts, on CI only, and no budget reads it. Reason: tracing with the sampling profiler slows the page (its start alone is a 160 to 320 ms task), so tracing a budgeted attempt would turn the measurement into the cause of misses.
- D5 (2026-12-13, part 2): the layer hint of Code step 1 (`will-change: transform` on the viewport while the view pans) is removed after two CI attempts. Reason: it failed the 35% presentation pan on both (24% to 31% dropped, long frames rastering the promoted layer off the main thread) and left the main thread's per-frame `Layerize` as it was (findings M5); the view-moving flag stays for Code step 2.
- D6 (2026-12-13, part 2): Code step 2 (`nodesPerBatchWhileMoving = 40` while the view pans) stays on the branch for now, without a CHANGELOG line. Reason: three CI attempts show no clear effect (findings M5) and no harm (every other job green); the adviser keeps it or removes it with the next plan. It can show the drawing progress label during a pan that adds more than 40 tables.
- D7 (2026-12-13, adviser): part 2's open question is answered with a new part 3 for the per-frame repaint, not with a budget change. Reason: M5 shows the cost is a full-document repaint on about half the pan frames, and the blueprint grid's `background-position` on the canvas container repaints the root of the canvas on every view change, a cause no part has tried yet; a budget changes only with a measured reason, and there is none while a known cause is untried. Part 2's step 2 (`nodesPerBatchWhileMoving`) goes in part 3 unless part 3's measurements show it helps (M5: with `onlyRenderVisibleElements` the batch size barely changes what a frame mounts). Prove the margin moves to part 4 (#699); part 3 is #701; #698 closed.

- D8 (2026-12-13, part 3): the traced variants (M6) convicted the grid (Commit) and the minimap (Paint) but not the per-frame `Layerize`, which also stays with the viewport on a layer of its own (worse, not used) and with all three switched off. The grid moved to its own translated layer, the minimap frame to an svg over its shapes, part 2's smaller batches were removed (D7), and the traced variants are trimmed to the baseline (the mechanism stays, `traceVariants`). No CHANGELOG line yet. Reason: the measured gain is in Commit and Paint, not yet in the dropped share across runners (one of three attempts failed on the slowest runner seen), so the line waits for part 4 to show it holds; the remaining cause is outside this part's plan.
- D9 (2026-12-13, adviser): part 3's open question is answered with (a), a new part 4 that stops the per-frame mounting and unmounting, not (b) or (c). Reason: (b) changes the PF-01.6 criterion, which is the owner's; (c) weakens PF-01.5, which the owner set as "stable and fast" (2026-12-02), and M6 names a cause not yet tried: the canvas already culls to the subscription rectangle, so Svelte Flow's `onlyRenderVisibleElements` culls a second time on every frame, and that is what changes the DOM on every pan frame. Prove the margin moves to part 5 (#699); part 4 is #702; #701 closed.

- D10 (2026-12-13, part 4): Option A (Svelte Flow's culling off) is dropped after two CI attempts, and Option B is tried: Svelte Flow still culls, but to the view grown outward to whole steps of an eighth of the view (`steppedCullingArea` in our `@xyflow/svelte` patch), so the mounted tables change a few times per screen of panning, not on every frame. Reason: with culling off, `Layerize` still ran on most pan frames and cost about 11 ms a frame with 1,400 to 1,600 tables mounted at 15% (24.6% dropped on the 2,000-table pan), and the 35% pans got long tasks of 69 to 139 ms from mounting 150 cards a frame (findings M7 attempts 1 and 2). The patch's fix for unculled visible nodes (a copy of the node lookup, d0b4d75) stays: it is right whenever culling is off.
- D11 (2026-12-13, part 4): Option B (stepped culling) is removed and the `@xyflow/svelte` patch is back to df57541's; culling to the view on every frame stays. Reason: attempts 3 and 4 (findings M7) show the per-frame `Layerize` the same with stepped culling (about 207 per pan) and with the viewport on its own layer, the minimap and the grid hidden, so the mounting at the view's edge is not its cause (D9's premise does not hold); B's mount steps added 52 to 73 ms tasks at 15% on a middle runner.
- D12 (2026-12-13, part 4): part 4 stops without a canvas change and asks the adviser for the next step. Reason: both of its options are measured and dropped (D10, D11), and the traced variant `node-transforms-off` names the remaining cause with numbers (findings M7 attempt 5): Svelte Flow places every node with its own `transform: translate()`, and without those transforms the per-frame `Layerize` costs a tenth to a twentieth as much (lasso 1,206 to 98 ms per pan, presentation 646 to 31 ms) and the busy share falls 13 to 18 points. Placing nodes with `left` and `top` in our `@xyflow/svelte` patch is a new approach, not in this part's plan.
- D13 (2026-12-13, adviser): part 4's open question is answered yes: a new part 5 places the nodes with `left` and `top` in our `@xyflow/svelte` patch, traced against `node-transforms-off` as the target. Reason: M7 attempt 5 measures the per-node transforms as the cause of the per-frame `Layerize` (a tenth to a twentieth of the cost without them), and the change is one line of a patch we already carry; the PF-01.6 cut-off and the budgets stay the owner's. Prove the margin moves to part 6 (#699); part 5 is #703; #702 closed.

## Handoff

- Done: part 4 measured its two options and named the remaining cause; it changed no canvas code (blocked, D12). Five CI runs (findings M7): Option A, Svelte Flow's culling off (4e1ebd4, d0b4d75; dropped, D10: `Layerize` still on every pan frame and about 11 ms each with 1,400 to 1,600 tables mounted, 24.6% dropped on the 15% pan, 69 to 139 ms tasks at 35%); Option B, culling to the view grown to steps of an eighth (011a3f4; dropped, D11: `Layerize` unchanged at about 207 per pan, 52 to 73 ms mount-step tasks on a middle runner). Traced variants showed the viewport on its own layer, the minimap and the grid hidden do not remove `Layerize` either (attempts 3 and 4).
- Remaining cause, with numbers (M7 attempt 5, run 49066748419, a slower runner): every node is placed by Svelte Flow with its own `transform: translate()` (`node_modules/@xyflow/svelte` 2.0.3, `dist/components/NodeWrapper/NodeWrapper.svelte:270`). With `.svelte-flow__node { transform: none !important; }` (`node-transforms-off`, only for measuring) `Layerize` per pan falls lasso 1,206 to 98 ms, presentation 646 to 31 ms, pan 1,013 to 399 ms; Commit 167 to 176 ms to 11 ms; busy 75.7% to 57.9% (lasso). The pan scenario's remaining 399 ms is not yet attributed (the plain lines' svg is the next suspect). The `Worker.onmessage` frame (C5) was not re-measured in part 4.
- Code as left: the app is as at df57541 (culling to the view on every frame; `patches/@xyflow%2Fsvelte@2.0.3.patch` restored). Only `apps/web/tests/performance/canvas-speed-pages.ts` changed: `traceVariants` is baseline plus `node-transforms-off` (kept as the reference for a fix's before and after). No CHANGELOG line (nothing users notice yet).
- Budgets on the head commit's run: the job failed on PF-01.5 lasso (15%: 19.6%, 18.4%) and presentation (15% and 35%: tasks of 51 to 54 ms) on a slower runner; the thin margin is unchanged. Earlier part 4 runs on faster runners passed. Every other job on 24d705a passed (e2e and parity shards included; `passed` fails only with `performance`, and `acceptance` is skipped after it).
- Left: parts 5 (D13) and 6.
- Decisions: D1 to D13.
- Measuring: scripts in `~/prefetch/dbtablesketch/canvas-speed-margin/scripts/` (`summarize-variants.sh <label> <run> <job>` now also lists the part 4 variants, `frame-events.ts`, `show-attempt.sh`); runs in `../runs/p4-a1` to `p4-c1`.
- Files: this folder (`findings.md` M7, this README), `apps/web/tests/performance/canvas-speed-pages.ts`.
- Pull request: #700 (draft).
- Open questions: none (part 4's was answered in D13).
