# canvas-lines-and-detail Lines that cross the view, and the Optimized view switch (#3 CV-03.3, #827 CV-25)

The owner found two canvas problems on 2026-12-18. First, a relationship line vanishes when its two tables are far apart: select it, zoom in and scroll along it, and once both tables are outside the view the line is gone (CV-03.3, reworded and unticked). Second, zooming out hides table rows (the levels of detail, PF-01.2, and the rectangles, PF-01.6), which the owner does not want by default: tables keep every row at every zoom, and a new Optimized view switch in Preferences, off by default, turns today's behavior on for large diagrams (CV-25). The speed checks of PF-01.4 to PF-01.6 run with Optimized view on; the default view gets a lighter speed check of its own (CV-25.4).

The criteria are in `docs/plans/acceptance/01-canvas-editor.md` (CV-03.3, CV-25) and `07-platform.md` (PF-01.2, PF-01.4 to PF-01.6, reworded to say "with Optimized view on"). The design preview (`/d/online-shop`) gets the switch first and the owner looks at it before the real canvas follows (D1). A second task, relationship line colors, follows this one (both change the canvas).

The work is six parts (parts 5 and 6 added on 2026-12-18 after part 4's measurement, D4). Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue canvas-lines-and-detail part N from docs/plans/tasks/canvas-lines-and-detail/README.md.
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
| Worktree | `worktrees/canvas-lines-and-detail` (the only feature worktree) | 2026-12-18 |
| Branch | `feat/canvas-lines-and-detail` from `origin/develop` at `9cf38856`; each part pulls it first | 2026-12-18 |
| Commits | `<type>:[#827] summary` (`#3` for part 1's CV-03.3 commits) | 2026-12-18 |
| Pull request | #832 (draft; part 6 marks it ready) | 2026-12-18 |
| CI | every part | 2026-12-18 |
| Issues | #3 (CV-03), #827 (CV-25), #256 (PF-01); part sub-issues #828 to #831, #833, #834 (label `part`) | 2026-12-18 |
| Criteria | CV-03.3, CV-25.1 to CV-25.4 (tests name them; the adviser ticks them at the fold); PF-01.2, PF-01.4 to PF-01.6 reworded, still ticked | 2026-12-18 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/canvas-lines-and-detail`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): RL-09.2, SE-10.1, SE-04.1, WS-02.3, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled. Stop pushing commits that change only this README to dodge a flake; say so in Handoff.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Design preview parity: the preview is the owner's reference; the real canvas matches it. The preview changes only as D1 says. Behavior tests run the same steps on both pages where both have the feature.
- Speed: PF-01.4 to PF-01.6 must keep passing with Optimized view on (their specs switch it on); no budget changes but CV-25.4's new one.
- Rust: fmt, clippy (`--workspace --all-targets --locked -- -D warnings`), `cargo test -p dbtablesketch-core --locked`, then `cargo clean`; the TypeScript reference core changes with the Rust core and the conformance suite proves both. App: the changed package's Vitest and `bun run check`. Never run Playwright locally.
- No user-visible change until part 4, which adds the `CHANGELOG.md` lines. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/canvas-lines-and-detail/`.

## Shared result files

- `crates/dbtablesketch-core/src/viewing/viewport.rs`, `src/rendering/render_scope.rs` and the TypeScript reference core's viewing requests, if the core is the cause (part 1).
- `apps/web/src/lib/features/canvas/` (`canvas-geometry.ts` `detailForZoom`, `isRectanglesDrawing`, `canvas-view.svelte`, `diagram-canvas.svelte`).
- `apps/web/src/lib/features/diagrams/preferences-dialog.svelte` and a new view preference state class.
- `apps/web/tests/e2e/canvas-lines-in-view.spec.ts`, `canvas-optimized-view.spec.ts`; `apps/web/tests/performance/canvas-speed.spec.ts`; `performance-budgets.json`.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-lines-crossing-the-view.md` | opus | #828 | A failing test first (zoomed in on the middle of a long line, both tables out of view, selected and not), then the cause found and fixed so a line crossing the view stays drawn on both canvases (CV-03.3) |
| 2 | `part-02-optimized-view-switch.md` | opus | #829 | The view preference (remembered in this browser), the Preferences View section with Optimized view on both canvases and in server mode, the design preview following it; then the owner's look (D1) (CV-25.1, the preview half of CV-25.2 and CV-25.3) |
| 3 | `part-03-real-canvas-follows.md` | opus | #830 | The real canvas keeps every row at every zoom with the switch off and uses the levels of detail and rectangles with it on, at once; the PF-01.4 to PF-01.6 specs switch it on (CV-25.2, CV-25.3) |
| 4 | `part-04-default-speed-and-ready.md` | opus | #831 | The default view's speed check in its measuring stage, the first CI measurement in `measurements.md` and the CHANGELOG lines; stopped at its rule (15% too slow) for the owner (CV-25.4) |
| 5 | `part-05-lighter-full-tables.md` | opus | #833 | Full tables cheaper to pan when zoomed out: the default view's 500-table pan at 15% traced on CI and its main costs removed, aiming for PF-01.4's 500-table budgets (D4) |
| 6 | `part-06-default-budgets-and-ready.md` | opus | #834 | The default view's budgets set from 10 CI runs, the budgets test, the pull request ready (CV-25.4) |

## Status

- [x] Plan drafted 2026-12-18.
- [x] Part 1 Lines crossing the view (CV-03.3), 2026-12-18
- [x] Part 2 Optimized view switch, then the owner's look (CV-25.1), 2026-12-18; waiting for the owner's look (D1)
- [x] Part 3 Real canvas follows (CV-25.2, CV-25.3), 2026-12-18
- [x] Part 4 Default speed: measuring stage and changelog (CV-25.4), 2026-12-18; stopped at Code step 4 (15%: a 430 ms task, 43.5% dropped); the owner chose to speed it up first (D4)
- [ ] Part 5 Lighter full tables when zoomed out (D4)
- [ ] Part 6 Default budgets and ready (CV-25.4)

## Decisions

- D1 (2026-12-18, the owner): the design preview gets the Optimized view switch (in its Preferences) first; part 2 ends at a gate: the adviser shows the owner the preview and starts part 3 only after the owner approves or their changes are made. The owner approved changing the preview for this when describing the feature ("yes. these are correct"). The preview does not switch levels by zoom today, so with the switch off it stays as it is. Closed 2026-12-18: the owner looked at the preview's switch and approved ("approved").
- D2 (2026-12-18, adviser, the owner agreed): Optimized view lives in Preferences, per browser, not in Diagram settings, since it is about how fast this computer draws. The server build has no Preferences today (saving there needs none); it gets the dialog with only the View section.
- D3 (2026-12-18, adviser, the owner agreed): the existing speed checks (PF-01.4 to PF-01.6) run with Optimized view on, as their budgets were set for the levels of detail and rectangles; the default view gets its own lighter check (CV-25.4) whose budgets come from its CI measurements by #694's rule (the worst measured plus about 10%).
- D4 (2026-12-18, the owner's answer to part 4's stop): make the default view faster before setting its budgets. Part 5 removes the main costs of panning full tables when zoomed out (part 4's trace: about 300 ms in the `mousemove` handler, 130 ms rendering, 96 ms style and layout at 15% with 360 tables drawn) and aims for PF-01.4's 500-table budgets (no task over 50 ms, at most 10% dropped) at 100%, 35% and 15%, with Optimized view off and the same drawing (every row; no levels, no rectangles). If those are not reached once the measured main costs are gone, part 5 stops with the numbers and the owner decides. Part 6 then measures 10 runs and sets the budgets by #694's rule (no stop rule there unless the worst is still past 200 ms or 50%).

## Handoff

- Part 5 in progress (2026-12-18): T1 to T5 in `measurements.md`. F1 (handles only on a hovered or selected table, resting dots not drawn, inline icons) took the 15% pan to 11.7% dropped with no long task (100% and 35%: 0.0%) but its plain dots changed the Blog's 50% parity comparison (`posts` row text half a pixel lower) in a way F2 and F3 did not fix; F4 keeps Svelte Flow's handles on every full table, with resting dots `visibility: hidden` and inline icons, T6 measures it. Runner speed varies a lot (15% traced: 17% to 47% on similar code). Local Vitest: the canvas folders pass except 33 tests that need the WASM core, which is not built in this worktree (the same cause as `bun run check`'s two typecheck errors); CI builds it. Part 4's notes below still hold.
- Done: part 4's Code steps 1 to 3 and 5 (the adviser added parts 5 and 6 after the owner's answer, D4). Part 4: `measurePan` takes an options object (`beforeMeasuring`, `tracePath`, `isOptimizedViewOn`, default on; `canvas-low-zoom-speed.spec.ts` and `saveTrace` use it). `checkBudgets` in `canvas-speed.spec.ts` takes a `BudgetCheck` (`isOptimizedViewOn`, `budgetAt`, `linePrefix`, `attachmentPrefix`; the default is PF-01.4's), and `CV-25.4 with Optimized view off, panning 500 tables at 100%, 35%, 15% stays within the default view's budgets` uses `defaultViewBudgetFor(zoom)` on `canvas.defaultViewBudgetsByZoom` and prints `Optimized view off, 500 tables at <zoom>%: ...`; no traces with it off. `performance-budgets.json` holds the measuring stage (10000 ms and 1 at each zoom, the `$comment` says TEMPORARY MEASURING STAGE). `CHANGELOG.md` has the three lines (Fixed: the line crossing the view; Changed: every row at every zoom; Added: the Preferences View section and Optimized view, server mode too) and three existing Unreleased lines now start "With Optimized view on" (the rectangles, the name-only cards below 25%, key columns below 50%), since they only hold with the switch on.
- Blocked at Code step 4 (the stop rule): the first measurement (run 50228939146, job 154915096040, `measurements.md`) has the default view at 15% with a 430 ms task and 43.5% dropped (360 full tables, 13,667 elements and 22,303 text nodes); 100% and 35% have no long task (1.8% dropped at most). Measuring stopped after one attempt, since any budget at 15% would be at least 475 ms and 0.48. The owner decides, for example: accept wide 15% budgets measured over 10 runs; drop the 15% zoom from CV-25.4 (reword it to 100% and 35%); or make the default view lighter at 15% first (a new task).
- Left: part 5 (D4: make the default view faster first), then part 6, which finishes part 4's step 3 (at least 10 attempts: re-run the `performance` job one at a time, `gh run rerun <run> --job <job>`), step 4 (`measurements.md`, budgets, `$comment` pointing at `docs/plans/archive/canvas-lines-and-detail/measurements.md`, the `CV-25.4` test in `scripts/performance-budgets.test.ts`: a draft is in `~/prefetch/dbtablesketch/canvas-lines-and-detail/draft-cv-25-4-budgets-test.patch`, it caps tasks at 220 ms and shares at 0.55, so change those if the owner widens the limits) and step 6 (description, `gh pr ready 832`). Scratch scripts: `~/prefetch/dbtablesketch/canvas-lines-and-detail/scripts/measure-runs.ts <run> 10` (waits for each attempt, saves the performance job's log, re-runs only that job) and `summarize-default-view.ts` (worst, 95th percentile, median and #694's budgets per zoom).
- Decisions: none new (the stop rule is the plan's own).
- Files: `apps/web/tests/performance/canvas-speed-pages.ts`, `canvas-speed.spec.ts`, `canvas-low-zoom-speed.spec.ts`, `performance-budgets.json`, `CHANGELOG.md`, `measurements.md` (new), this README.
- CI: the measuring commit `6d1ac2f8` ran the `performance` job green (11 tests); the rest of its run waited on runners; the end report line gives the head commit's state.
- Open questions: how to budget or change the default view at 15% (above).
