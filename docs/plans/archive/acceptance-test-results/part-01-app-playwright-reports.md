# Part 1: App Playwright reports

## Goal

The app's e2e shards and the performance job upload their Playwright JUnit reports on every run that runs tests; the `acceptance` job waits for them, downloads them into its reports folder and reads them; `acceptance.ts` tells a test that did not run (its suite was a no-op) from one that failed (D3). Tests name DR-06.1 and DR-06.2. Rust is part 2, the website part 3.

## Read first

- `README.md` (rules, D3) and Handoff.
- `scripts/acceptance.ts` lines 1 to 20 and 140 to 240 (JUnit reading, `testPassed`, `checkAcceptance`), and `scripts/acceptance.test.ts` (find the DR-06 tests with `grep -n "DR-06" scripts/acceptance.test.ts`).
- `.github/workflows/ci.yml` lines 152 to 290 (`acceptance`, `roadmap`, `e2e`, `performance`).

## Known facts

- Checked 2026-12-10 on `976727d`: `apps/web/playwright.config.ts:22` and `apps/web/playwright.performance.config.ts` write JUnit to `test-results/e2e-junit.xml` and `test-results/performance-junit.xml` in CI. The `e2e` job uploads `apps/web/test-results/` only `if: failure()` as `playwright-results-<job index>`; `performance` uploads `performance-results` always but only when the canvas changed.
- `acceptance` (`ci.yml:152` to `:185`) needs only `changes`; it writes `test-reports/scripts.xml` and one Vitest report per package, then runs `bun scripts/acceptance.ts --reports test-reports`. With `--reports`, an empty folder is an error (`acceptance.ts:362`).
- `testPassed` (`acceptance.ts:170` to `:178`) matches a result by the exact title, `suite > title` (Vitest) or `module::function` (Rust); `checkAcceptance` sets `passed` to `null` only when there are no results at all, else `true`/`false` per criterion.
- Playwright's JUnit `testcase name` is the title path joined with ` › ` (describe blocks then the title) and `classname` the file; check the real format in a CI report before matching (download one with `gh run download <run> -n <artifact>`).
- `scripts/ci/workflow-gates.test.ts` rejects a job-level `if`, path filters and a gate that misses a job.

## Code

- Files:
  - `.github/workflows/ci.yml`:
    - `e2e`: a step after the tests, `if: always() && needs.changes.outputs.js == 'true'`, uploading only `apps/web/test-results/e2e-junit.xml` as `junit-e2e-${{ matrix.project }}-${{ strategy.job-index }}` (1 day retention, `if-no-files-found: ignore`). Keep the failure artifact as it is.
    - `performance`: the same for `apps/web/test-results/performance-junit.xml` as `junit-performance` when the canvas changed.
    - `acceptance`: `needs: [changes, e2e, performance]`; a step before the check, `actions/download-artifact` (pinned like `upload-artifact`'s version family) with `pattern: junit-*`, `merge-multiple: true`, `path: test-reports/playwright`; it must not fail when no artifact exists (no-op shards): check the action's behavior with a pattern that matches nothing and add `continue-on-error: true` only on that step if needed, never on the check.
  - `scripts/acceptance.ts`: `NamedTest` knows its suite (`"bun" | "vitest" | "playwright" | "rust"`, from the file it was found in: `scripts/**` bun, `apps/*/src`, `packages/*` vitest, `apps/*/tests/**` and `website/tests/**` playwright, `crates/**` rust). With `--reports`, the suites that ran are those with at least one result in the folder (a Playwright report has `testcase` `classname` ending in `.spec.ts`; detect each suite from its results, write the rule down in a comment). A criterion's `passed` is `true` if any of its tests passed, `false` if a test of a suite that ran did not pass, and `null` if none of its tests' suites ran (D3). `testPassed` also matches Playwright names (`... › title`).
  - `scripts/acceptance.test.ts`: `DR-06.1 a Playwright test in a report counts as passed`, `DR-06.1 a test whose suite did not run in this change counts as not run`, `DR-06.2 an Accepted feature fails when its Playwright test ran and failed`, `DR-06.2 an Accepted feature does not fail when its Playwright suite did not run`.
- Pattern to copy: the existing DR-06 tests in `scripts/acceptance.test.ts`; the `performance` job's upload step.
- Local checks: `bun test scripts/acceptance.test.ts scripts/ci/workflow-gates.test.ts`, `bun scripts/acceptance.ts`, `bun run check`.

## Steps

1. `git pull` on `ci/acceptance-test-results`.
2. The `acceptance.ts` rules and their tests (clean stop point: commit after the tests pass).
3. The workflow changes; push; in the CI run, open the `acceptance` job's log and confirm it read the Playwright reports (add one log line to `acceptance.ts` with the number of results per suite, for example `Results read: 412 bun, 980 vitest, 1,350 playwright`).
4. Commit (`ci:[#514] the acceptance check reads the app's Playwright reports`), push, wait for every check and fix what this part broke.
5. Tick this part in Status, rewrite Handoff (the suite detection rule and the log line for part 2), commit and push.

## Done when

- The four new DR-06 tests pass, the old ones still do, and the `acceptance` job's log shows Playwright results read on a run where the app changed.
- A docs-only change still passes `acceptance` (the suite did not run, D3): check it on this branch's plan commit run or note how it was checked.
- CI passes on the head commit.

## Review before ending

- `bun test scripts/ci/workflow-gates.test.ts` passes and no job-level `if` was added.
- Tick this part in README Status and rewrite README Handoff.
