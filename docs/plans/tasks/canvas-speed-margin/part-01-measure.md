# Part 1: measure the 2,000-table scenarios at 15% on CI

## Goal

`findings.md` names, with numbers, what makes the PF-01.5 scenarios at 2,000 tables miss their budgets at 15% zoom on CI: which long animation frames and long tasks, from which scripts and functions, in which phase (lasso, selection, pan, presentation drawing), and how often.

## Read first

1. This plan's README (Rules, Decisions).
2. `apps/web/tests/performance/canvas-speed.spec.ts` (84 lines) and `canvas-speed-pages.ts` (the measuring code: long tasks, long animation frames with script attribution, frame gaps, how a scenario is retried, what a failure prints).
3. `performance-budgets.json` (`canvas`) and `apps/web/playwright.performance.config.ts`.
4. The `performance` job in `.github/workflows/ci.yml` (it uploads `apps/web/test-results/` as `performance-results`) and the canvas patterns in `scripts/ci/changes.ts` (which files make the job run).
5. `apps/web/src/lib/features/canvas/canvas-geometry.ts` (the rectangle and line-end cut-offs) and only the canvas files the data points to.

## Known facts

1. Failed first attempts with this failure, to mine before running anything new: CI runs 49032544694, 49024928560, 49023660526, 49020417593, 49006845865, 49000882533, 48998132361, 48992974343, 48981046848, 48977214171 (`gh run view <id> --log-failed`, `gh run download <id> -n performance-results` into `~/prefetch/dbtablesketch/canvas-speed-margin/`; artifacts may have expired, the logs have not).
2. The test already observes `long-animation-frame` entries with each script's `sourceURL`, `invoker` and `invokerType`; in a minified build those name chunk files and short function names. If the data cannot be read back to source, build the performance app with source maps (only for this job, never shipped) or keep names readable in that build, and record how as a Decision.
3. At exactly 15% the canvas draws table nodes, not rectangles (rectangles start below 15%, PF-01.6), so up to 2,000 table nodes can be in the scene.
4. Playwright's Chromium can record a trace (`browser.startTracing(page, { path, categories })`, then `stopTracing`); saving one trace of each 2,000-table scenario at 15% as part of `performance-results` gives a profile to read. Traces are large: record only those scenarios, and only on CI.
5. Re-run the job on the branch without empty commits: `gh run rerun <run> --job <performance job id>`; each run's first attempt counts. The `performance` job runs only when canvas patterns change (fact Read first 4); this branch changes the test files, so it runs.

## Code

Files: `apps/web/tests/performance/canvas-speed-pages.ts` (record a trace for the 2,000-table scenarios at 15%; print the long animation frames' script attribution grouped by script and invoker on every run, not only on failure), the performance build config if fact 2 needs source maps, `docs/plans/tasks/canvas-speed-margin/findings.md`, this plan's README.

1. Mine fact 1's runs: for each failed scenario, the zoom, the longest tasks, the dropped-frame share and the long animation frames' scripts. Write a first table in `findings.md`.
2. Add the attribution summary and the trace (facts 2 and 4); push; run the job five times on the branch head (fact 5), downloading each run's artifacts.
3. Read the traces (with `bunx --bun` tools or by summarizing the trace JSON with a Bun script in `~/prefetch/...`, not committed): the top self-time functions during the 15% pan for each scenario, style and layout time, paint and compositing time, garbage collection. Map minified names back to source files.
4. `findings.md`: per scenario, what share of the frame budget each cause takes, ranked; which ones part 2 should change and the expected effect; what is runner noise. No canvas code changes in this part.

## Steps

1. `git pull` on `fix/canvas-speed-margin`.
2. Follow the Code section.
3. Local checks: `bun run check` (Playwright never runs locally).
4. Commit (`test:[#694] ...` for the measuring code, `docs:[#694] ...` for findings) with this README's Status and Handoff, push, and read CI on the head commit; the `performance` job may fail (that is what is measured): every other check must pass.

## Done when

- When `findings.md` ranks the causes of the 15% misses at 2,000 tables with numbers from at least five CI runs and their traces, and every check on the head commit passes except a `performance` miss that the findings explain.

## Review before ending

- No canvas behavior changed; traces are not committed; temp files only in `~/prefetch/dbtablesketch/canvas-speed-margin/`.
- Tick this part in README Status and rewrite README Handoff (the ranked causes, the files and functions part 2 should change, the measuring commands).
