# Part 2: Offline feature tour

## Goal

An e2e tour of the Phase 1 features with the network blocked after load (tables, columns, lines, groups, notes, undo, save to browser storage, Save as > Download, open a `.dbts.json` and an `.sql` file, the import dialog, SQL and image export, presentation, the command palette, back to the list and open again), and a test that records every request during a session and finds none outside the app's own origin. Anything the tour shows is still fetched on demand gets loaded ahead the way part 1 does (PG-10.2).

## Read first

- `README.md` (rules, D3) and Handoff from part 1.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 69 (PG-10.2).
- The files the Code section names.

## Known facts

- Checked 2026-12-09 on `01b26db`: helpers for these steps already exist in `apps/web/tests/e2e/` (`canvas-behavior-pages.ts`, `diagram-files.ts`, `browser-storage.ts`, `canvas-diagrams.ts`); `docsUrl` and `sourceCodeUrl` (`apps/web/src/lib/app-info.ts`) are links the user clicks into a new tab, not requests the app makes.
- Part 1 (Handoff, D5): `prefetchAppCode()` sets `<html data-app-code-prefetched="true">` when done; `goOfflineAfterPrefetch(page)` in `apps/web/tests/e2e/offline-after-load.spec.ts:15` waits for it and calls `setOffline(true)`.
- A `bun run build` on 2026-12-09 (`01b26db`): the client has one dynamic import (the design preview editor, which part 1 prefetches) and one worker file; the absolute URLs in the build are JSON schema `$id` values, the docs and source code links and library comments, none fetched. Error page node `nodes/1` is not prefetched (not needed for the tour).

## Code

- Files:
  - `apps/web/tests/e2e/offline-pages.ts` (new): shared offline steps.
    ```ts
    // Steps for the offline tests (PG-10.2, D3): wait for the app's prefetch, then block the network
    // and record every request that still tries to leave, so a test can show nothing was fetched.
    /** Waits until the app has loaded its on-demand code, blocks the network and returns the URLs
     * of requests that fail from then on (a live list; data: and blob: URLs are left out). */
    export async function goOfflineAfterPrefetch(page: Page): Promise<string[]> {
      await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
      const failedRequestUrls: string[] = [];
      page.context().on("requestfailed", (request) => {
        if (!isInMemoryUrl(request.url())) { failedRequestUrls.push(request.url()); }
      });
      await page.context().setOffline(true);
      return failedRequestUrls;
    }
    /** data: and blob: URLs never reach the network. */
    export function isInMemoryUrl(url: string): boolean { return url.startsWith("data:") || url.startsWith("blob:"); }
    ```
  - `apps/web/tests/e2e/offline-after-load.spec.ts`: drop its own `goOfflineAfterPrefetch` and import it from `./offline-pages`; each of its 3 tests ends with `expect(failedRequestUrls).toEqual([])` (`const failedRequestUrls = await goOfflineAfterPrefetch(page);`).
  - `apps/web/tests/e2e/canvas-behavior-pages.ts`: move `columnRowOnCanvas`, `centerOf` and `dragFromColumn` here from `relationships.spec.ts:52` to `:60` and `:126` to `:138`, exported unchanged; `relationships.spec.ts` imports them.
  - `apps/web/tests/e2e/offline-feature-tour.spec.ts` (new), real editor only, `test.describe("offline feature tour", ...)`. Every test opens its page online, calls `const failedRequestUrls = await goOfflineAfterPrefetch(page)`, does its steps with a visible check after each, and ends with `expect(failedRequestUrls).toEqual([])`. Tests and the steps to copy:
    1. `PG-10.2 offline after load: tables, columns, lines, groups and notes are added and undo takes the last one back`: open the blog with `openDiagramFile(page, { id: blogId, text: blogFileText }, "blog")` (`canvas-diagrams.ts:213`, `diagram-files.ts:12`; the blog's table and column ids are at `relationships.spec.ts:30` to `:36`, copy the ones used). Toolbar Table (`canvas-behavior.spec.ts:644`, the status bar counts one more table); Add column on `users` (`columns.spec.ts:94` to `:112`, its `openTable` and `columnList` at `:52` to `:60`; type a name and Enter, the new row shows on the canvas); a line from users.email to posts.id with `dragFromColumn` (`relationships.spec.ts:142` to `:155`, `[data-relationship-edge]` count goes up by one); toolbar Note then Escape (`canvas-behavior.spec.ts:647` to `:651`); select `users` with `clickHeader` and toolbar Group (`canvas-behavior.spec.ts:3349` to `:3352`, a pressed `[data-group-header]` shows); `ControlOrMeta+z` removes the group again.
    2. `PG-10.2 offline after load: Save writes to this browser and the diagram opens again from the list`: `openSample(page, "real")`, offline, rename with `renameDiagram(page, "Offline shop")`, `saveInBrowser(page)` (`diagram-files.ts:88`), the link "Back to your diagrams" (`new-and-copy.spec.ts:33`), open "Offline shop" from the list (`offline-after-load.spec.ts`, the saved diagram test), its title and table count show.
    3. `PG-10.2 offline after load: Save as Download and opening a .dbts.json and an .sql file work`: `openSample(page, "real")`, offline, `downloadWithSaveAs(page)` returns text that parses as JSON with `format_version`; then `dropFile(page, blogFile)` and `dropFile(page, shopSqlFile)` as in `open-and-save.spec.ts:68` to `:120` (copy the steps that follow each drop there), each opens with its tables.
    4. `PG-10.2 offline after load: the import dialog imports pasted SQL`: `openSample(page, "real")`, offline, File > Import, paste `CREATE TABLE gift_cards (id bigint PRIMARY KEY);`, Import; the status bar counts one more table (copy from `import-dialog.spec.ts:28` to `:70` and its IM-01.1 test at `:76`).
    5. `PG-10.2 offline after load: SQL and PNG export download`: `openSample(page, "real")`, offline, PostgreSQL export contains `CREATE TABLE` (`export-dialog.spec.ts:85` to `:95`, its helpers `openExportFromMenu`, `exportDialog`, `downloadText` at the top of that file), PNG export starts with the PNG magic bytes (`export-images.spec.ts:14` to `:35` and `:155` to `:163`; copy only what one PNG needs).
    6. `PG-10.2 offline after load: presenting and the command palette work`: `openSample(page, "real")`, offline, Present then Escape (`presentation-start-stop.spec.ts:72` to `:90`, check the presentation toolbar shows and hides), then `ControlOrMeta+k` opens the palette and Escape closes it (`command-palette.spec.ts:54` to `:75`).
    Copy small locators the steps need into the spec; move a helper into a helper file only when it is longer than a few lines.
  - `apps/web/tests/e2e/offline-same-origin.spec.ts` (new), one test, online the whole time: `PG-10.2 every request in a session goes to the app's own origin`. Before `goto`, `page.context().on("request", (request) => requestUrls.push(request.url()))`. Steps: the list, New diagram and Create, toolbar Table, `saveInBrowser`, PostgreSQL export download, Help > About opened and closed (`help-about.spec.ts`, no link clicked), "Back to your diagrams", open the diagram again. Then `const appOrigin = new URL(page.url()).origin;` and `expect(requestUrls.filter((url) => !isInMemoryUrl(url) && new URL(url).origin !== appOrigin)).toEqual([])`, plus `expect(requestUrls.length).toBeGreaterThan(0)`.
- App fixes: when a tour test shows a request that fails offline (in `failedRequestUrls`) or a step that breaks, load that code or file ahead in `prefetchAppCode()` (`apps/web/src/lib/app-prefetch.ts`) the way part 1 did, with a unit test where the logic allows, and record it as a Decision. Do not change the design preview.
- If CI shows a tour test taking more than 30 s, split it into two tests with the same title prefix.

## Steps

1. `git pull` on `feat/offline-and-deep-links`.
2. Follow the Code section.
3. `bun run check`; push and read the e2e shards for the new spec.
4. Commit (`test:[#249] tour the Phase 1 features offline and check every request stays on the app's origin`, or `feat:` when app code changed) with Status and Handoff, push, wait for CI and fix what this part broke.

## Done when

- PG-10.2 has passing e2e tests in CI covering the offline tour and the same-origin check; every other check passes.

## Review before ending

- Each step of the tour asserts a visible result, not only that no error was thrown.
- Tick this part in README Status and rewrite README Handoff.
