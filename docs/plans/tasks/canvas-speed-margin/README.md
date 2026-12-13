# canvas-speed-margin PF-01.5 at 2,000 tables passes the performance job on the first attempt (#694)

The `performance` job in CI failed on 28 of 105 first attempts from 2026-12-11 19:00 to 2026-12-12 23:00 UTC, on every branch and on `develop`, almost always on the two PF-01.5 scenarios at 2,000 tables (`apps/web/tests/performance/canvas-speed.spec.ts`: the lasso then pan, and the presentation pan) at 15% zoom: long tasks of 50 to 80 ms and up to 24.6% dropped frames (budgets: no task over 50 ms, at most 20% dropped at 2,000 tables, two attempts per scenario, `performance-budgets.json`). The failures are spread over the whole window, so the margin is thin rather than one merge having broken it. At 15% the canvas still draws table nodes (rectangles start below 15%, PF-01.6), so the 15% pass with 2,000 tables in groups, notes, hand-shaped lines, enums, badges and a selection is the heaviest case.

This task finds where the long tasks and dropped frames at 15% come from, fixes the cause in the canvas without changing what it shows (the design preview parity tests stay green), and proves the job passes first time repeatedly. Budgets change only with a measured reason recorded as a Decision, never to make a failure pass.

The work is three parts. Run each one in its own new session so the context stays small.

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
| 3 | `part-03-prove-margin.md` | opus | #699 | The performance job passing first time on repeated runs with the measured margin in `findings.md`; the pull request ready |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 Measure (2026-12-13: five CI runs with traces; causes ranked in findings.md M4)
- [ ] Part 2 Fix (in progress: Code step 1 measured and removed, D5; step 2 on CI)
- [ ] Part 3 Prove the margin

## Decisions

- D1 (2026-12-13, adviser): measure on CI before changing code, since the laptop does not run Playwright and the failures are about the CI runners' margin. Reason: a fix without a trace would guess.
- D2 (2026-12-13, adviser): every part on Opus. Reason: canvas speed is subtle and must not change what the canvas shows.
- D3 (2026-12-13, part 1): the performance build emits hidden source maps (`bun run build --sourcemap hidden` in `playwright.performance.config.ts`) and the `performance` job uploads them with `performance-results`. Reason: a local macOS build gives different chunk names than CI's (`3.Cj7zuI9C.js` against `3.DnRzk-_W.js`), so only CI's own maps can read its traces; hidden maps add no comment to the scripts and leave their names and bytes as shipped (checked locally: the same chunk names with and without).
- D4 (2026-12-13, part 1): the trace comes from one more measurement after the budgeted attempts, on CI only, and no budget reads it. Reason: tracing with the sampling profiler slows the page (its start alone is a 160 to 320 ms task), so tracing a budgeted attempt would turn the measurement into the cause of misses.

- D5 (2026-12-13, part 2): the layer hint of Code step 1 (`will-change: transform` on the viewport while the view pans) is removed after two CI attempts. Reason: it failed the 35% presentation pan on both (24% to 31% dropped, long frames rastering the promoted layer off the main thread) and left the main thread's per-frame `Layerize` as it was (findings M5); the view-moving flag stays for Code step 2.

## Handoff

- Done: part 1. `findings.md` M1 (ten failed first attempts mined), M2 (five CI runs on this
  branch: 49046285150 and 49047364175 attempts 1 to 4, every job passed, two second attempts;
  each with traces of the three 2,000-table scenarios at 15%), M3 (every task over 30 ms by
  cause) and M4 (the ranked causes). The speed tests print every long frame's scripts grouped by
  invoker and place, and on CI measure each 2,000-table scenario at 15% once more with a saved
  trace (not budgeted, D4); the performance build's hidden source maps are uploaded with
  `performance-results` (D3). No canvas code changed.
- Ranked causes (M4): C1 full-document paint and compositing on every pan frame (20% to 37% of
  the frame budget on slower runners; leads most tasks over 30 ms); C2 mount bursts of up to 150
  tables in one frame (`nodesPerBatch`, `canvas/canvas-view.svelte:158`; style 22 to 35 ms in one
  task, the longest pan and lasso tasks); C3 major garbage collection (52 to 92 ms single tasks,
  two of five presentation traces); C4 hit testing (4% to 7%) and C5 the core's answers (2% to
  3%) are not for part 2.
- For part 2: C1, `will-change: transform` on `.svelte-flow__viewport` only while the view moves
  (styled from `canvas/canvas-view.svelte`), and check the minimap
  (`canvas-ui/canvas-minimap.svelte:48`, `backdrop-blur`, repaints every frame); C2, a smaller
  `nodesPerBatch` during a gesture (for example 40 to 50, 150 at rest). Keep the still canvas
  identical for the parity tests.
- Measuring: push, then `gh run rerun <run> --job <performance job id>` for more runs. Per
  attempt: the job log (`gh run view --job <id> --log`) and the attempt's own
  `performance-results` artifact by id (`gh api repos/shibbirweb/dbtablesketch/actions/runs/<run>/artifacts`,
  then `.../actions/artifacts/<id>/zip`; every attempt keeps its own). Traces are in
  `test-results/*/2000-tables-15-<scenario>-traced.trace.json`, maps in `build/`. The reading
  scripts are in `~/prefetch/dbtablesketch/canvas-speed-margin/scripts/` (`read-trace.ts <trace>
  <build folder>`, `summarize-run.sh <label>`, `fetch-attempt.sh <label> <job> <artifact>`,
  `mine-logs.ts`), not committed.
- Left: parts 2 and 3.
- Decisions: D1 to D4.
- Files: this folder, `apps/web/tests/performance/canvas-speed-pages.ts`,
  `apps/web/tests/performance/canvas-speed.spec.ts`, `apps/web/playwright.performance.config.ts`,
  `.github/workflows/ci.yml` (performance-results path).
- Pull request: #700 (draft).
- Open questions: none.
