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
- [ ] Part 3 Cheaper lines
- [ ] Part 4 Steady

## Decisions

- D1 (2026-12-11): every part commits and pushes to `fix/steady-pan-speed`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): all parts on Opus; the plan starts with a measurement. Reason: canvas speed and preview parity (the owner's rule); part 6 of `canvas-pixel-parity` showed small guesses can make it worse.
- D3 (2026-12-11, adviser): no budget raised, nothing in `performance-budgets.json` changed, the look unchanged. Reason: the owner (CV-19 Q6 and earlier): make it faster or measure it steadier, never raise a budget; the preview wins.
- D4 (2026-12-11, adviser, Q1, recommended (a); the owner may change it): the lean name-only card (C2) is the collapsed form of the shared `TableCard` in `features/canvas-ui/table-card/`, which both canvases render; its markup may change, its pixels may not, and the parity shards stay green with no looser threshold. Reason: the real canvas is built from the preview's own components (CV-19), and one component keeps the comparison honest.
- D5 (2026-12-11, adviser, Q2, recommended (a)): with C1 the plain lines layer gives its line count as `data-drawn-lines`, read by the speed tests where there are no Svelte Flow edges, as `countDrawnTables` reads `data-drawn-tables`. Reason: it counts the same lines, so it measures the same pan.

## Handoff

- Done: part 2. F17 (`findings.md`): the lasso release was one Svelte flush that removed and re-inserted every touched card's selection marks, since the lasso set was cleared in the same update as the selection. Kept, each measured untraced at 15% on CI: C5 (`8f18e0a`, `bcc9158`: `CanvasState.releaseLasso` clears the lasso after the selection reached the nodes; the lasso frame 17 ms, was 59 ms), C2 (`8d89f00`: the collapsed card is the `collapsedContent` snippet with no text between its tags and a plain chevron-right `svg`; 16.0 to 4.0 text nodes a table), C4 (`42da1a6`: the patched `drag` action builds `XYDrag` on the node's first `pointerover`; 2,000 tables at 15%: 3.2% pan, 5.4% lasso, 2.2% presenting, no long task, against 8 to 17% before), C3 (`dde36ec`: a collapsed node is named by its `ariaLabel`, its card has no hidden label; 8.0 elements and 3.0 text nodes a table; axe green). C6 not applied (reason in its Result). The parity shards and every e2e shard passed on `dde36ec`.
- Left: part 3 (C1, then C7, C8 only if still needed), part 4.
- Decisions: D1 to D5; none new.
- Files: `findings.md`, `apps/web/tests/performance/canvas-speed-pages.ts` (`busiestFunctionsOf`, `lassoReleaseWork`, behind `CANVAS_PROFILE=1`; the profile is off in CI again since `625e7bb`), `apps/web/src/lib/features/canvas/canvas-state.svelte.ts` (`releaseLasso`), `canvas-state.svelte.test.ts` (new, 2 PF-01.5 tests), `canvas-view.svelte` (`finish` of the lasso), `features/canvas-ui/table-card/table-card.svelte` (`collapsedContent`, `selectionMarks`, `issueBadge`, `lockBadge` snippets, `headerStyle`), `features/canvas/nodes/table-collapsed-node.svelte`, `flow-elements.ts` and `flow-elements.test.ts` (TH-04.3 now expects the collapsed node's `ariaLabel`), `patches/@xyflow%2Fsvelte@2.0.3.patch` (the `dist/actions/drag/index.js` hunk).
- Open questions: none.
- Known: the untraced runs vary by runner more than C2 or C3 save (the re-run of `8d89f00`, job 150078752171, was slower everywhere, 35% included), so judge part 3's changes on the 35% control lines too. The `ci:` commit `625e7bb` did not stage this README (the progress rule); the commits after it do.
