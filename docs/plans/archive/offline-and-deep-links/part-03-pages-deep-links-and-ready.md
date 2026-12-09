# Part 3: Pages deep links and ready

## Goal

Tests named PG-10.1 in the Pages site's e2e: the static app loads under `/dbtablesketch/app/`, and deep links to `/dbtablesketch/app/d/<id>` load the editor, on a fresh load and a reload. Then every check is green, the pull request has its description and is marked ready.

## Read first

- `README.md` (rules) and Handoff from part 2.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 68 (PG-10.1).
- `website/tests/e2e/site.spec.ts` lines 1 to 95 (the deep link helper and the WS-01.1 and WS-01.3 tests to copy).

## Known facts

- Checked 2026-12-09 on `f4ed5a0`: `website.yml` builds the site with the app under `/dbtablesketch/app/` (`scripts/build-pages-site.ts`) and runs `website/tests/e2e/` with `bun run test:e2e`, served as GitHub Pages serves it. `site.spec.ts:28` to `:46` creates a diagram named "Deep link diagram" in the app to get an id; `:72` to `:93` reload a deep link (WS-01.3).

## Code

- Files:
  - `website/tests/e2e/app-deep-links.ts` (new): move from `website/tests/e2e/site.spec.ts` unchanged and export them: `expectPathname` (`:22` to `:27`), `deepLinkDiagramName` (`:28` to `:29`), `createDiagramInApp` (`:32` to `:44`) and `expectAppAtDeepLinkDiagram` (`:46` to `:48`), with the imports they need (`expect`, `Page` from `@playwright/test`, `basePath` from `../../playwright.config`). Top comment: `// Steps shared by the Pages site's app tests (WS-01, PG-10.1): a diagram created in the app gives the deep links an id.` `site.spec.ts` imports the four names from `./app-deep-links` and keeps everything else as it is.
  - `website/tests/e2e/pages-app-deploy.spec.ts` (new), `test.describe("the app on Pages", ...)`, top comment `// PG-10.1: the static app is deployed under /dbtablesketch/app/, and deep links to /dbtablesketch/app/d/<id> load the editor, served the way GitHub Pages serves it (or the live site with SITE_URL).` Three tests, each standing alone:
    1. `PG-10.1 the static app loads under /dbtablesketch/app/ with its code from there`: before `goto`, collect script requests: `page.on("request", (request) => { if (request.resourceType() === "script") { scriptPaths.push(new URL(request.url()).pathname); } })`. `await page.goto(`${basePath}/app/`)`; `await expectPathname(page, `${basePath}/app/`)`; the heading `{ level: 1, name: "Your diagrams" }` is visible; `expect(scriptPaths.length).toBeGreaterThan(0)`; `expect(scriptPaths.filter((path) => !path.startsWith(`${basePath}/app/`))).toEqual([])`.
    2. `PG-10.1 a deep link to /dbtablesketch/app/d/<id> loads the editor in a new tab and after a reload`: `const diagramId = await createDiagramInApp(page);` then `const deepLinkPage = await page.context().newPage();` (same context, so the diagram saved in this browser is there), `await deepLinkPage.goto(`${basePath}/app/d/${diagramId}`)`, `await expectAppAtDeepLinkDiagram(deepLinkPage)`, the pathname is `${basePath}/app/d/${diagramId}`; `await deepLinkPage.reload()`, the same two checks again.
    3. `PG-10.1 a deep link to a diagram this browser does not have opens the app, not the website's not found page`: `await page.goto(`${basePath}/app/d/no-such-diagram`)`; the pathname stays `${basePath}/app/d/no-such-diagram`; the website's not found page is not shown and the app shows its own answer. Before writing the assertions, find the app's text for a missing diagram with `grep -n "notFound\|not found\|could not be found" apps/web/src/lib/i18n/en.ts` and the website's not found heading in `website/tests/e2e/site.spec.ts` (the test "other missing paths show the website's not found page", about `:244`); assert the app's text is visible and the website's heading is not. If the app shows no message of its own for a missing id, assert the app's "Back to your diagrams" link or the list heading instead, whichever the app shows, and note which in Handoff.
- Pattern to copy: `website/tests/e2e/site.spec.ts:72` to `:83` (WS-01.3, a deep link and a reload).
- Local checks: `bun run check` (the website's TypeScript is in it). The website's e2e runs only in CI (`website build` job, and `website live` after merge).

## Steps

1. `git pull` on `feat/offline-and-deep-links`.
2. Follow the Code section; `bun run check`.
3. Commit (`test:[#249] name the Pages deploy and deep link tests PG-10.1`) with Status and Handoff, push, wait for every check (performance, the website jobs and CodeQL too) and fix what this part broke.
4. Write the pull request description (summary, the criteria now fully tested: PG-10.1 and PG-10.2, test plan as plain bullets) and run `gh pr ready`.

## Done when

- The PG-10.1 tests pass in the `website build` job; every check on the head commit passes; the pull request is ready.

## Review before ending

- Handoff lists each criterion with the tests that cover it, for ticking at the fold.
- Tick this part in README Status and rewrite README Handoff.
