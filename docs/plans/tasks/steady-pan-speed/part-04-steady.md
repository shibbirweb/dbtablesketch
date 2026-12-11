# Part 4: Steady

## Goal

The `performance` job passes on 3 runs of the head commit with no task over 50 ms at 2,000 tables and no budget changed, every check green, the CHANGELOG line, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `findings.md` (the Result column of parts 2 and 3).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) Parts 2 and 3 kept C5, C2, C4, C3, C1 and C8 (`findings.md`); 29 of 29 checks passed on `11debe9`. Runs of the code at 2,000 tables at 15% since part 3: 0.5 to 15.9% dropped, and on some slower runners one task of 51 to 52 ms in a mount step (lasso or presenting). So three runs may still show a near-miss.
- (2026-12-11, adviser) If a run misses: the one cost presenting adds over the plain pan is hit testing in a mount step (4.5 against 0.6 ms) from `.is-presenting .svelte-flow__viewport *` (`pointer-events: none` on every viewport element, `canvas-view.svelte`); the lasso pan's worst frame was render only (style and layout 25 ms). See the C7 row and part 3's Handoff.

## Code

Files: `CHANGELOG.md`, `findings.md` (a "Three runs" section), and only if a run misses, the change for that miss (see 3).

1. CHANGELOG, under `## [Unreleased]`, `### Changed`, one line for users, for example: `Panning, selecting with the lasso and presenting a very large diagram zoomed out are smoother: tables and lines are lighter to draw below 25%, and lines far from a selection are drawn as one layer.` Commit (`docs:[#617] ...`) with this README's Status and Handoff, push.
2. Three runs of the head commit: the push's run, then two re-runs of the `performance` job only (`gh run rerun <run id> --job <performance job id>`, wait, read; then again). Write in `findings.md` under "Three runs" each run's 2,000 tables at 15% lines (pan, lasso, presenting: dropped, long tasks, longest) and the 500 tables lines' long tasks, with the job ids.
3. If any of the three has a task over 50 ms: find which step from the printed long frame, make the smallest change for it (for a presenting mount step, the hit testing above: for example `pointer-events: none` on the viewport element alone while presenting if the drawings layer and the text field still get the pointer, checked by the presentation e2e tests; for a lasso mount step, the render cost the line names), one `fix:[#617] ...` commit, then start the three runs again on the new head. If two rounds of this still miss, stop with `Part 4 blocked:` and the numbers, never raising a budget.
4. When three runs pass: every check on the head commit green (29 check runs, read them), then the pull request description with `gh pr edit 623 --body-file ~/prefetch/dbtablesketch/steady-pan-speed/pr-body.md`: Summary bullets (what made the pan slow, each kept change C5, C2, C4, C3, C1, C8 in one line with its measured effect, no budget changed), a Test plan of plain bullets (the three runs, `canvas-plain-lines.spec.ts`, the new Vitest tests, the parity shards), no checkboxes, no closing keywords, no tool or model names. Then `gh pr ready 623`.

Local checks: `bun run check` (never Playwright on the laptop).

## Steps

1. `git pull` on `fix/steady-pan-speed`.
2. Follow the Code section.
3. Read the `performance` job on 3 runs of the head commit (the push and two `gh run rerun <run id> --failed` or full re-runs); write the three runs' 2,000 tables at 15% lines in `findings.md`.
4. CHANGELOG line under `## [Unreleased]`, `### Changed`, if users notice (a smoother pan on very large diagrams zoomed out counts).
5. Every check on the head commit green (29 check runs); the pull request description (Summary bullets, a Test plan of plain bullets, no checkboxes, no closing keywords); tick this part in Status, rewrite Handoff, commit and push; `gh pr ready <n>`.

## Done when

- The `performance` job passes on 3 runs of the head commit with no task over 50 ms at 2,000 tables, and `findings.md` holds the three runs' lines.
- Every check passes on the head commit, and the pull request is ready.

## Review before ending

- `git diff origin/develop -- performance-budgets.json` is empty.
- Tick this part in README Status and rewrite README Handoff.
