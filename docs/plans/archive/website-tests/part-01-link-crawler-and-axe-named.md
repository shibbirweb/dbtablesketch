# Part 1: Link crawler and axe named

## Goal

The Pages site's link crawler is named WS-10.1 and checks every page under the base path: it starts from the landing page, every docs page in sidebar order, `/changelog/`, `/llms.txt` and `/llms-full.txt`, and follows the links in the text files as well as the HTML pages. The axe tests are named WS-10.2. Lighthouse (WS-10.3) is part 2.

## Read first

- `README.md` (rules).
- `docs/plans/acceptance/08-distribution-website.md` lines 98 to 104 (WS-10).
- `website/tests/e2e/site.spec.ts` lines 1 to 22 (imports, `wikiFolder`) and 225 to 283 (the crawler and the axe tests).

## Known facts

- Checked 2026-12-10 on `ab37718`: `site.spec.ts:225` is `test("every internal link resolves", ...)`, a queue from `${basePath}/` that requests each path (status 200), skips crawling under `${basePath}/app/`, and pushes the pathname of every same-origin `a[href]` under the base path; `:250` to `:258` expect the visited set to contain `/`, `/docs/`, `/docs/getting-started/`, `/changelog/` and `/app/`.
- `site.spec.ts:261` to `:282` loop over `["/", "/docs/", "/changelog/"]` with the title `` `axe finds no accessibility violations on ${pagePath} in light and dark` ``.
- `docsPageOrder(wikiFolder)` (`website/lib/docs/docs-page-order.ts:90`, already imported at `site.spec.ts:8`) returns every docs page URL without the base path, for example `/docs/getting-started/`.
- `/llms.txt` lists docs pages as markdown links whose targets already carry the base path; `site.spec.ts:153` extracts them with `/\]\((\/[^)]+)\)/g`.

## Code

- Files: only `website/tests/e2e/site.spec.ts`.
- Crawler (`:225`): rename the title to `WS-10.1 every page loads under the base path and every internal link resolves`. Replace `const queue = [`${basePath}/`];` with:

  ```ts
  const queue = [
    `${basePath}/`,
    ...docsPageOrder(wikiFolder).map((docsPath) => `${basePath}${docsPath}`),
    `${basePath}/changelog/`,
    `${basePath}/llms.txt`,
    `${basePath}/llms-full.txt`,
  ];
  ```

  After the status check and the `/app/` skip, add a branch for text files before `page.goto`:

  ```ts
  if (path.endsWith(".txt")) {
    const markdownLinks = [...(await response.text()).matchAll(/\]\((\/[^)\s]+)\)/g)];
    for (const markdownLink of markdownLinks) {
      // The targets are absolute paths; drop any # part.
      const linkedPath = (markdownLink[1] ?? "").split("#")[0] ?? "";
      if (linkedPath.startsWith(`${basePath}/`)) {
        queue.push(linkedPath);
      }
    }
    continue;
  }
  ```

  For HTML pages, after `await page.goto(path);` add `await expect(page.getByRole("heading", { level: 1 }).first(), `${path} has no h1`).toBeVisible();` so "loads" means the page rendered, not only answered.
  Extend the final `expect.arrayContaining([...])` with `` `${basePath}/llms.txt` `` and `` `${basePath}/llms-full.txt` ``, and add after it:

  ```ts
  for (const docsPath of docsPageOrder(wikiFolder)) {
    expect(visited.has(`${basePath}${docsPath}`), `${docsPath} was not visited`).toBe(true);
  }
  ```

- Axe (`:262`): rename the title to `` `WS-10.2 axe finds no accessibility violations on ${pagePath} in light and dark` ``. Nothing else changes.
- Pattern to copy: `site.spec.ts:143` to `:166` (WS-05.1, reading `/llms.txt` and its links).
- Local checks: `bun run check`. The website e2e runs only in CI (`website build`).

## Steps

1. `git pull` on `feat/website-tests`.
2. Follow the Code section; `bun run check`.
3. `bun scripts/acceptance.ts | grep -A4 "WS-10"` shows tests named WS-10.1 and WS-10.2.
4. Commit (`test:[#288] name the link crawler WS-10.1 and the axe tests WS-10.2`) with Status and Handoff, push, wait for CI on that commit (`gh pr checks <n> --watch`), and fix what this part broke (a page with no `h1` is a test fix only if the page is meant to have none; record it in Handoff).

## Done when

- `website build` passes on the head commit with the WS-10.1 and WS-10.2 tests in its log; every other check passes or Handoff names a failure this part did not cause.

## Review before ending

- The crawler still skips crawling inside `/app/` and still checks `/app/` answers 200.
- Tick this part in README Status and rewrite README Handoff (which tests cover WS-10.1 and WS-10.2, for ticking at the fold).
