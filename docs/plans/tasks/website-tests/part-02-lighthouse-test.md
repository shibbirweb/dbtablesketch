# Part 2: Lighthouse test

## Goal

A Playwright test named WS-10.3 runs Lighthouse on the landing page and checks performance, accessibility, best practices and SEO are each at least 90, in a Playwright project that runs after the other website tests. The scores CI measures go into Handoff. Making the page meet a budget it misses is part 3.

## Read first

- `README.md` (rules, D2 and D3).
- `docs/plans/acceptance/08-distribution-website.md` line 104 (WS-10.3).
- `website/playwright.config.ts` (whole file, 48 lines).
- `website/package.json` (devDependencies).

## Known facts

- Checked 2026-12-10: `lighthouse` 13.8.0 on npm, Apache-2.0, ESM (`exports` `./core/index.js`), `engines.node >= 22.19`; it brings `puppeteer-core`, `chrome-launcher` and `axe-core` among others. `scripts/ci/licenses.ts:10` allows Apache-2.0 and MPL-2.0.
- Playwright runs on Node from `.nvmrc` (`website.yml`, `actions/setup-node`), so the test imports `lighthouse` on Node.
- `website/playwright.config.ts` has one project, `chromium`, and `retries: 1` in CI.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/website-tests`; `bun install`.
2. Follow the Code section; `bun scripts/ci/licenses.ts` and `bun run check` pass.
3. Commit (`test:[#288] check the landing page against Lighthouse budgets, WS-10.3`) with Status and Handoff, push, wait for CI.
4. Read the four median scores from the `website build` log (the test prints them) and write them in Handoff. A budget miss is not this part's failure: record it for part 3 and say which audits cost the most points. A test that cannot run (Lighthouse cannot reach Chromium, an import error) is this part's to fix.

## Done when

- The WS-10.3 test runs in `website build` and prints the four median scores; Handoff lists them and, for any below 90, the audits that cost the most.
- `bun scripts/ci/licenses.ts` and `bun run check` pass; every other check passes or Handoff names a failure this part did not cause.

## Review before ending

- The `chromium` project does not pick up the Lighthouse spec, and the `lighthouse` project runs only after it.
- Tick this part in README Status and rewrite README Handoff.
