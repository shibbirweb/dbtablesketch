# Part 3: Website reports and ready

## Goal

`website.yml`'s e2e jobs keep their JUnit reports and a step in that workflow runs `acceptance.ts` against them for the tests that workflow runs (D4); every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 2; `.github/workflows/website.yml`.
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) `website.yml`'s `build` job (lines 65 to 104) runs `bun run test:e2e` in `website/` when `needs.changes.outputs.website == 'true'`; `website/playwright.config.ts:26` to `:28` writes JUnit to `test-results/e2e-junit.xml` on CI, the same file name as the app's. Its class names are `.spec.ts` files, so today `resultSuite` would call them `playwright`, not `website`, and they would never match the website tests (`testFileSuite` gives `website/**/*.spec.ts` the `website` suite).
- (2026-12-11, adviser) Website tests name PG-10.1, WS-01.1, WS-01.3, WS-03.2, WS-03.3, WS-05.1, WS-05.2, WS-06.1, WS-10.1 and WS-10.3 (`website/tests/e2e/`).
- (2026-12-11, adviser) `checkAcceptance` (`scripts/acceptance.ts:293` to `:334`) mixes doc problems (ticked without a test, README table) with run problems (`<feature> is Accepted but <criterion> has no passing test in this run`). The `acceptance` job in `ci.yml` already checks the docs on every change; the website step must not fail the site build on a doc problem the CI job reports anyway.
- (2026-12-11, adviser) `scripts/ci/changes.ts:25` to `:36` (`websitePatterns`) decides when `website build` runs; `scripts/acceptance.ts` is not in it. A workflow change runs every area (`:57`), so this part's own pull request runs the website e2e.
- (2026-12-11, adviser) `develop` moved: `actions/setup-node` is 7.2.0 there (#542, `website.yml` and `ci.yml`). Merge it in first (step 1 of Code).

## Code

Files: `website/playwright.config.ts`, `.github/workflows/website.yml`, `scripts/acceptance.ts`, `scripts/acceptance.test.ts`, `scripts/ci/changes.ts` and `scripts/ci/workflow-gates.test.ts`.

1. Bring `develop` in: `git fetch && git merge origin/develop -m "chore:[#514] merge develop into ci/acceptance-test-results"`. Resolve nothing by hand beyond what git asks; push.

2. `website/playwright.config.ts`: the CI JUnit file becomes `test-results/website-junit.xml` (comment: its file name places it in the website suite, as `performance-junit.xml` does).

3. `scripts/acceptance.ts`, `resultSuite`: next to the `rust-junit.xml` rule, `website-junit.xml` returns `"website"`; update the doc comment. Keep the order: file-name rules first.

4. `scripts/acceptance.ts`: run problems kept apart. `CheckResult` gains `runProblems: string[]`, the "is Accepted but ... has no passing test in this run" lines (also still in `problems`, so the CI job is unchanged). `main` takes `--run-results-only`: it prints and fails only on `runProblems` (the doc checks belong to `ci.yml`'s `acceptance` job); the per-feature summary lines still print. Name the flag in the file's top comment.

5. `website.yml`, `build` job, after "Build the site and test it under /dbtablesketch/":

   ```yaml
   # D4 of the acceptance-test-results plan: the website's own e2e results, checked here since
   # artifacts stay in their workflow run; ci.yml's acceptance job checks the docs.
   - if: always() && needs.changes.outputs.website == 'true'
     name: Acceptance criteria against the website's test results
     run: bun scripts/acceptance.ts --reports website/test-results --run-results-only
   ```

   `always()` so a failed e2e run still reports which criteria failed; the job fails either way. If `website/test-results` has no report (the build failed before the tests), `acceptance.ts` prints "No test results found" and exits 1, which is right: the job is already failing.

6. `scripts/ci/changes.ts`: add `/^scripts\/acceptance\.ts$/` to `websitePatterns` (the site build now runs it), with a test case where `areasFor` is tested (`scripts/ci/workflow-gates.test.ts`; copy an existing website case).

7. `scripts/acceptance.test.ts`, tests naming DR-06 (copy part 2's two tests):
   - `DR-06.1 a website report is read as the website suite`: a Playwright-shaped XML with classname `landing.spec.ts`, read with `junitResults(xml, "website/test-results/website-junit.xml")`, gives `suite: "website"`; the same XML read as `apps/web/test-results/e2e-junit.xml` gives `playwright`.
   - `DR-06.2 run results only reports an Accepted feature's failed website test, not doc problems`: `checkAcceptance` with an Accepted feature whose website test failed and a ticked criterion with no test: `runProblems` has only the first; `problems` has both.

8. Local checks: `bun test scripts/acceptance.test.ts scripts/ci/workflow-gates.test.ts`, `bun run check`, and once `bun scripts/acceptance.ts` with no flags (must still pass).

9. Push; on the commit open the `website build` log and confirm the new step's `Results read:` line shows `website` results and passes; record it in Handoff. No job is added or renamed.

10. When every check passes on the head commit: tick Status, rewrite Handoff (the final summary for the adviser's fold: what each part did, D1 to D5, what is left for the owner), commit, push, then `gh pr ready 536`.

## Steps

1. `git pull` on `ci/acceptance-test-results`.
2. Follow the Code section.
3. Local checks: `bun test scripts/acceptance.test.ts scripts/ci/workflow-gates.test.ts`, `bun run check`.
4. Commit (`ci:[#514] ...`), push, wait for every check on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming DR-06.
- CI passes on the head commit.

## Review before ending

- `bun test scripts/ci/workflow-gates.test.ts` passes and no job-level `if` was added.
- Tick this part in README Status and rewrite README Handoff.
