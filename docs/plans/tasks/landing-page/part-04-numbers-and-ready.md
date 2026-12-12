# Part 4: Numbers, motion and ready

## Goal

The Numbers section shows the counts from `productCounts` with links to the sections that list them, the open source section and footer are checked, the page's animations stop under reduced motion and it makes no request to another site (WS-02.2), the counts match their lists on the page (WS-02.3), the CHANGELOG line is in and the pull request is ready.

## Read first

- `README.md` (rules, decisions D2 to D9) and the Handoff.
- `docs/plans/acceptance/08-distribution-website.md`, WS-02.
- `website/lib/landing/product-facts.ts` (`productCounts`), `website/app/(home)/page.tsx`.
- `website/components/landing/how-it-works-section.tsx`, `works-with-section.tsx` (the lists the numbers link to and their data attributes), `open-source-section.tsx`, `hero-section.tsx` lines 1 to 25, `website/components/site-footer.tsx`, `wordmark-spotlight.tsx`.
- `website/app/global.css` lines 100 to 215 and 355 to 380 (every `@keyframes` and its reduced motion rule).
- `website/tests/e2e/landing-page.spec.ts`, `website/playwright.config.ts` lines 1 to 20 (`basePath`, `siteOrigin`).
- `CHANGELOG.md` lines 7 to 20 (Unreleased, Added).

## Known facts

- (2026-12-12, part 3) `page.tsx` is Hero, How it works, Two ways, Quick start, Works with, Features, Open source; every section but the hero and open source has an `id` and `scroll-mt-20`.
- (2026-12-12, part 3) Animations today: `relationship-flow` (hero diagram), `format-flow-across` and `format-flow-down` (How it works), `terminal-caret-blink` (Quick start), `wordmark-link-flow` (footer), each with a `prefers-reduced-motion: reduce` rule in `global.css`.
- (2026-12-12, part 3) Lighthouse performance is 100 with gzip (D9); the budget stays 90 and is never lowered.
- (2026-12-12, adviser) The acceptance check counts a criterion as passing when any test naming it passes, in Bun, Vitest, Playwright or the website suites; WS-02.3 already has Bun tests in `product-facts.test.ts`, and this part adds the end-to-end one.

## Code

Files: new `website/components/landing/numbers-section.tsx`, `website/app/(home)/page.tsx`, `open-source-section.tsx`, `hero-section.tsx` (an `id` only), `website/app/global.css` (only for the numbers' motion), `website/tests/e2e/landing-page.spec.ts`, `CHANGELOG.md`, `findings.md`; `~/prefetch/dbtablesketch/landing-page/pr-body.md`.

1. `numbers-section.tsx` (`<section id="numbers" aria-labelledby="numbers-heading" className="scroll-mt-20 ...">`, `SectionHeading` with a line such as `SELECT count(*) FROM ...;`): three links in a row (stacked on phones), each `<a href="#works-with" data-number="databases">` (and `#how-it-works` for `import-formats` and `export-formats`) holding the count from `productCounts` as plain text in a large mono figure and a label ("databases", "import formats", "export formats"). The figure is the real number in the HTML (no JavaScript counter, no number drawn only by CSS), so readers, search and the test see it; any motion is a short `motion-safe` rise or fade of the figure, off under reduced motion like the others. Accessible names read as a sentence, for example "3 databases, see the list".
2. `page.tsx`: Numbers between Features and Open source. Give the hero `id="hero"` and open source `id="open-source"` (with `scroll-mt-20`) so the order test can find every section.
3. `open-source-section.tsx`: the record's `runs_on` says what is true today, `your browser` (D7: no server until the Docker image); check the other fields and the footer for anything not true today (no "Self-host", no "GitHub Pages", no planned features) and fix it there.
4. `landing-page.spec.ts`, each test opens its own page:
   - `WS-02.1 the landing page shows its sections in the order of 07-site.md`: the section ids in DOM order are `hero`, `how-it-works`, `two-ways`, `quick-start`, `works-with`, `features`, `numbers`, `open-source`, then the `contentinfo` footer.
   - `WS-02.2 every animation stops under reduced motion`: `page.emulateMedia({ reducedMotion: "reduce" })` before `goto`, then `document.getAnimations()` is empty after the page settles; and a second page with `reducedMotion: "no-preference"` has at least one running animation, so the first check means something.
   - `WS-02.2 the landing page loads nothing from other sites and sets no cookies`: collect every request (`page.on("request")`) from `goto` until `networkidle` and a scroll to the footer; every URL starts with `siteOrigin` (or is a `data:` URL); `context.cookies()` is empty; no `script[src]`, `link[href]` or `img[src]` points outside the site.
   - `WS-02.3 each number matches the list it links to`: for each `[data-number]` link, its figure equals `productCounts` (databases, importFormats, exportFormats) and equals the count of `[data-database]`, `[data-import-format]` or `[data-export-format]` items inside the section its `href` names; clicking it scrolls that section into view.
5. `CHANGELOG.md`, Unreleased, Added, one line for users, for example: "A new landing page: what DBTableSketch does today, how a SQL dump becomes a diagram and back, a quick start in the browser, the databases and formats it works with and the features you can use now." Nothing about the gzip preview server (D9) or the removed guide beyond what part 1 already wrote.
6. `findings.md`: Sections built rows and the Lighthouse row for this part's commit.
7. Once all 29 check runs on the head pass: the pull request description in `pr-body.md` (what users get; WS-02.1 to WS-02.3 now tested; the owner's D7 and D8: no Self-host until the Docker image, the GitHub Pages guide removed and WS-05.2 unticked; D9; findings Q2 left for a fix task; test plan as plain bullets, no closing keywords), `gh pr edit 636 --body-file ~/prefetch/dbtablesketch/landing-page/pr-body.md`, then `gh pr ready 636`.

Local checks: `cd website && bun test ./lib ./scripts && bun run typecheck`, then `bun run check` at the root and `bun scripts/ci/no-em-dash.ts`. Never Playwright on the laptop.

## Steps

1. `git pull` on `feat/landing-page`.
2. Follow the Code section (clean stop points: after the numbers; after the tests; after the CHANGELOG).
3. Commit (`feat:[#280] ...`, `test:[#280] ...`, `docs:[#280] ...`), push, wait for CI on the head commit and fix what this part broke. RL-09.2 and PF-01.5 are known near-flakes on the app jobs: re-run them once (`gh run rerun <run> --failed`).
4. Tick this part in Status, rewrite Handoff, commit and push, wait for CI on that commit, then mark the pull request ready.

## Done when

- When the `WS-02.2` and `WS-02.3` tests pass in CI, the CHANGELOG line is in, every check on the head commit passes and the pull request is ready.

## Review before ending

- `git diff origin/develop -- website/tests/e2e/landing-page-lighthouse.spec.ts` shows no lowered budget; the page text has no "Self-host", "GitHub Pages", "SQL Server", "SQLite", "code mode", "Docker" or "planned".

- Tick this part in README Status and rewrite README Handoff.
