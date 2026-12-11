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
- [x] Part 3 Cheaper lines (2026-12-11: C1 and C8 kept; C7 not applied, its cause gone after them, F18)
- [x] Part 4 Steady (2026-12-12: three clean performance runs on `c312e2c`, D6, F19; CHANGELOG line; pull request ready)

## Decisions

- D1 (2026-12-11): every part commits and pushes to `fix/steady-pan-speed`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): all parts on Opus; the plan starts with a measurement. Reason: canvas speed and preview parity (the owner's rule); part 6 of `canvas-pixel-parity` showed small guesses can make it worse.
- D3 (2026-12-11, adviser): no budget raised, nothing in `performance-budgets.json` changed, the look unchanged. Reason: the owner (CV-19 Q6 and earlier): make it faster or measure it steadier, never raise a budget; the preview wins.
- D4 (2026-12-11, adviser, Q1, recommended (a); the owner may change it): the lean name-only card (C2) is the collapsed form of the shared `TableCard` in `features/canvas-ui/table-card/`, which both canvases render; its markup may change, its pixels may not, and the parity shards stay green with no looser threshold. Reason: the real canvas is built from the preview's own components (CV-19), and one component keeps the comparison honest.
- D5 (2026-12-11, adviser, Q2, recommended (a)): with C1 the plain lines layer gives its line count as `data-drawn-lines`, read by the speed tests where there are no Svelte Flow edges, as `countDrawnTables` reads `data-drawn-tables`. Reason: it counts the same lines, so it measures the same pan.
- D6 (2026-12-12, part 4): the lasso scenario lets the Pan tool click's frame render (two frames and 200 ms) before it measures the pan, as the plain pan picks its tool before measuring. Reason: picking Pan restyles every mounted table (`draggable` and `nopan` flip on each node, F19), and that frame of style and layout with no script fell inside the measured pan on run 3 of `c018618` (53 ms); the strokes, budgets and attempts are unchanged, so it measures the same pan more truly.

## Handoff

- Done: part 4, so the plan's parts are done. CHANGELOG line under Unreleased, Changed (`c018618`). The three runs on `c018618` all passed, but run 3's lasso first attempt had a 53 ms task: the Pan tool click's restyle of every mounted table (`draggable` and `nopan` flip on each node), a frame with no script and 43 ms of style and layout that fell inside the measured pan (F19). `c312e2c` (D6) lets that frame render before the lasso scenario measures the pan, as the plain pan does. On `c312e2c` the `performance` job passed three runs (CI run 48846110333, jobs 150198922221, 150205592295, 150209509689), every scenario on its first attempt, no task over 50 ms at 2,000 or 500 tables (`findings.md`, Three runs); 29 of 29 check runs passed. `git diff origin/develop -- performance-budgets.json` is empty.
- Left: for the adviser: check this commit's CI (a docs-only commit; the code head measured is `c312e2c`), close #622, merge #623 once every check passes, tick nothing new (PF-01.4 and PF-01.5 were already ticked), fold and archive the plan. Picking the Pan tool with about 500 tables mounted still costs a frame of up to about 43 ms of style and layout on a slow runner (F19); it is not a pan, and no criterion measures it; a later task could keep nodes' classes stable across tool switches if it matters.
- Decisions: D1 to D6; D6 new (the lasso scenario measures the pan after the Pan tool's frame).
- Files: `CHANGELOG.md`, `apps/web/tests/performance/canvas-speed-pages.ts` (`lassoThenPan` waits two frames and 200 ms after the Pan click), `findings.md` (F19, Three runs), this README. The parts 2 and 3 files are in their Handoff lines in git history (`11debe9`).
- Open questions: none.
- Known: the pull request description is in `~/prefetch/dbtablesketch/steady-pan-speed/pr-body.md` and on #623.
