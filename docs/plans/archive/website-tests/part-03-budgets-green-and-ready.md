# Part 3: Budgets green and ready

## Goal

Every check on the head commit passes with the WS-10.1 to WS-10.3 tests green, and the pull request has its description and is marked ready. Part 2 found every Lighthouse budget already met, so no landing page code changes (D5).

## Read first

- `README.md` (rules, D5) and Handoff from part 2 (the scores).

## Known facts

- Part 2 (2026-12-10, run 48456847494 on `18e1168`): Lighthouse medians on the built site, performance 92 (92, 92, 92), accessibility 100, best practices 100, SEO 100; the WS-10.3 test took 16.8s in the `lighthouse` project. Every check on `e57d47b` passed (29).
- `website live` tests the deployed site only after a merge to `develop`, so the live Lighthouse run first happens after this pull request merges.

## Code

- No source changes. The only files this part changes are this plan's `README.md` (Status, Handoff).
- Pull request description for #501, written with `gh pr edit 501 --body-file <file>` (the file in `~/prefetch/dbtablesketch/website-tests/`), exactly these sections:

  ```
  WS-10 Website tests: the Pages site's link crawler, axe checks and a Lighthouse budget on the landing page.

  ## Changes

  - The link crawler (WS-10.1) starts from the landing page, every docs page in sidebar order, /changelog/, /llms.txt and /llms-full.txt, follows the links inside the text files too, and checks each HTML page shows a heading.
  - The axe tests on /, /docs/ and /changelog/ in light and dark are named WS-10.2.
  - A Lighthouse test (WS-10.3) runs the landing page three times with Lighthouse's default mobile settings and checks the median performance, accessibility, best practices and SEO scores are each at least 90. It runs in its own Playwright project after the other site tests. Adds the lighthouse dev dependency (Apache-2.0).

  ## Criteria now fully tested

  - WS-10.1, WS-10.2, WS-10.3

  ## Test plan

  - website build: WS-10.1 and WS-10.2 pass in the chromium project
  - website build: WS-10.3 passes in the lighthouse project (medians: performance 92, accessibility 100, best practices 100, SEO 100)
  - bun run check, bun scripts/ci/licenses.ts
  - After the merge, website live runs the same tests against the deployed site

  Closes #288
  ```

  Replace the medians in the test plan with the ones this part's own CI run prints (`gh run view --job <website build job id> --log | grep "Lighthouse http"`).

## Steps

1. `git pull` on `feat/website-tests`.
2. `bun run check` and `bun scripts/ci/licenses.ts` pass.
3. Tick this part in Status and rewrite Handoff (each criterion with the test that covers it), commit (`docs:[#288] the website tests are ready for review`), push, wait for every check (performance, the website jobs and CodeQL too: `gh pr checks 501 --watch`) and fix what this part broke.
4. Write the pull request description from the Code section with this run's medians, then `gh pr ready 501`.

## Done when

- The WS-10.3 test passes in `website build` on the head commit with every median at least 90; every check on the head commit passes; #501 has the description and is ready.

## Review before ending

- Handoff lists each criterion with the tests that cover it, for ticking at the fold.
- Tick this part in README Status and rewrite README Handoff.
