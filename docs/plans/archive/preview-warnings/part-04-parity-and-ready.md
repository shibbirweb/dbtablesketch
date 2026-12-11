# Part 4: Parity and ready

## Goal

The pixel comparisons show the issue badges on both samples instead of hiding them, the whole Issues panel is compared with the preview on both samples, the CHANGELOG line is in, the `performance` job passes three runs of the head commit with no task over 50 ms at 2,000 tables, every check is green and the pull request is ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `findings.md`: P1 to P3 and Tests and comparisons (parts 1 to 3).
- `apps/web/tests/e2e/design-parity-pages.ts` lines 320 to 355 (the injected styles that hide `[data-issue-badge]` on both sides) and `design-parity.spec.ts` lines 288 to 335 (CV-23.1, which shows one badge only).
- `apps/web/tests/e2e/design-parity-column-issues.spec.ts` (the Issues panel entries compared today).
- `CHANGELOG.md` lines 7 to 30 (Unreleased, Added).
- The archived `docs/plans/archive/steady-pan-speed/part-04-steady.md` Code and its `findings.md` "Three runs" (the three-run pattern).

## Known facts

- (2026-12-12, adviser) The comparisons hide every issue badge on both pages (`design-parity-pages.ts` 342 and 350) because "each page counts issues by its own rules"; part 1 made the real core count as the preview does on both samples (Vitest compares the messages), so the badges should now match. CV-23.1 forces one badge on `users` with a type neither page knows.
- (2026-12-12, adviser) Speed: P1 made the badge lean and the budgets passed, but the first `performance` run of part 2 (`00af493`) and of part 3 (`2dfda10`) each missed PF-01.5 at 2,000 tables (lasso or presentation, 53 to 69 ms tasks, some `Worker.onmessage` and `onmousemove`), passing on re-run. Before this task, the steady pan plan had three clean runs in a row (`c312e2c`). So three runs on the head must pass, and a miss is this task's to find, not runner variance, unless the same lines show on `develop`'s head in the same run window.
- (2026-12-12, adviser) Never change `performance-budgets.json` or the generated diagrams (D5); a measurement change only when it measures the same thing more truly, with a Decision.

## Code

Files: `apps/web/tests/e2e/design-parity-pages.ts`, `design-parity.spec.ts` (CV-23.1), a new `apps/web/tests/e2e/design-parity-issues-panel.spec.ts`, `CHANGELOG.md`, `findings.md` ("Three runs"), and only if a run misses, the smallest app fix; `~/prefetch/dbtablesketch/preview-warnings/pr-body.md`.

1. Remove `[data-issue-badge] { display: none !important; }` from both sides' styles, so CV-19.3's element comparisons on both samples include the badges as each page draws them. If a table's pixels then differ, find which side counts differently (part 1's rules against `diagramIssues`) and fix the real side; never the preview. CV-23.1: keep its forced badge case (one more issue on `users`) but without the `display: flex` override if the badge now shows on its own, and fix its comment.
2. `design-parity-issues-panel.spec.ts` (titles `EX-12.4 and CV-19.4 ...`, light and dark, both samples): open the Issues panel on both pages and compare the panel (the list with its fix buttons) pixel for pixel, as `design-parity-column-issues.spec.ts` compares entries (`openBoth`, `compareElements`, `expectNoDifferences`); scroll or compare entry by entry if the panel's list is windowed.
3. CHANGELOG under Unreleased, Added, one line for users, for example: "The Issues panel also warns about a column that looks like a foreign key but has no relationship, a foreign key without an index and a one-to-one link whose column is not unique, and offers one-click fixes (Add an id primary key, Link to, Add an index, Make it unique); an open table in the Tables list suggests the link under such a column."
4. Three runs of the head commit's `performance` job (the push run, then `gh run rerun <run> --job <performance job id>` twice, each after the last ends), written under "Three runs" in `findings.md`: per run the 2,000 and 500 tables lines (dropped share, long tasks, the long frames and their scripts) and the import time. If a run has a task over 50 ms or a scenario needs its second attempt: from the printed long frames find which script runs (for `Worker.onmessage`, which core event and what the page does with it during the pan, for example the issues event or badge counts re-derived for every table), make the smallest fix, push and start the three runs again. After two such rounds still missing, stop with `Part 4 blocked:` and the numbers.
5. Once three runs pass and all 29 check runs on the head are green: the pull request description in `pr-body.md` (what users get, the criteria EX-12.4, EX-12.5, RL-01.3 now tested, D5 and the badge change, the three runs; test plan as plain bullets, no closing keywords), `gh pr edit 630 --body-file ~/prefetch/dbtablesketch/preview-warnings/pr-body.md`, then `gh pr ready 630`.

Local checks: `bun run check`, `bun scripts/ci/no-em-dash.ts` (never Playwright or the performance suite on the laptop).

## Steps

1. `git pull` on `feat/preview-warnings`.
2. Follow the Code section (clean stop points: after the comparisons are green; after the CHANGELOG; after each run).
3. Commit (`test:[#615] ...`, `docs:[#615] ...`), push, wait for CI on the head commit and fix what this part broke.
4. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The issue badges and Issues panel comparisons pass on both samples, the CHANGELOG line is in, every check on the head commit passes and the pull request is ready.

## Review before ending

- `git diff origin/develop -- performance-budgets.json apps/web/tests/e2e/canvas-diagrams.ts` is empty (D5).

- Tick this part in README Status and rewrite README Handoff.
