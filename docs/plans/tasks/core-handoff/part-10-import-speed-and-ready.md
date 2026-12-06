# Part 10: Import speed and ready

## Goal

A performance test shows the main thread never blocks for more than 50 ms while the core imports a 1 MB SQL file (CR-02.2), then every check on the branch is green and the pull request is described and marked ready.

## Read first

- `README.md`, and Handoff from part 9.
- `docs/plans/acceptance/07-platform.md` lines 15 to 24.
- `apps/web/tests/performance/canvas-speed.spec.ts` lines 1 to 60 (how speed tests measure).

## Known facts

- Speed tests live in `apps/web/tests/performance/` and run in CI's `performance` job (`bun run test:performance`), checked 2026-12-06.
- Import runs in the worker; the measured window is decided in the Code section (from choosing the file until the import log shows, and the apply step's core work).

## Code

Checked against the code on 2026-12-06 (head `92f8cad`).

**1. Budget** (`performance-budgets.json`): add

```json
"import": {
  "sqlBytes": 1048576,
  "longestTaskMilliseconds": 50,
  "attempts": 2
}
```

and replace "Import and bundle size budgets (PF-03.1) ... are added here when they are checked" in `$comment` with a sentence for `import`: CR-02.2, a generated 1 MiB PostgreSQL file imported through the real editor's import dialog, no main-thread task over 50 ms from choosing the file until the imported tables are counted; may be measured once more when it misses. Keep the bundle size and WASM part of the sentence.

**2. The test**, new `apps/web/tests/performance/import-speed.spec.ts`. Copy the shape of `auto-layout-speed.spec.ts` (budget read from the JSON, attempts, a printed line, `testInfo.attach`, the assertion on the last attempt) and the long-task part of `installFrameRecorder` in `canvas-speed.spec.ts:49` (a `PerformanceObserver` on `longtask`, `takeRecords()` on stop). No frame counting: only long tasks matter here.

```ts
/**
 * A PostgreSQL file of at least `bytes`: tables `import_table_0001`, ... of 30 columns each
 * (several types, NOT NULL, defaults, a comment on every fifth column), each with an index and a
 * foreign key to the table before, so the core parses, resolves and lays out real work.
 */
function generateSql(bytes: number): { sql: string; tableCount: number }

function installLongTaskRecorder() // in the page: window.longTaskRecorder = { start(), stop(): number[] }

async function importOnce(page: Page, sql: string, tableCount: number): Promise<number[]> {
  // fresh page each attempt: openSample(page, "real") (online shop, PostgreSQL, from ../e2e/canvas-behavior-pages)
  const tablesBefore = /* status bar count, as tablesInStatusBar in import-dialog.spec.ts */;
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = page.getByRole("dialog", { name: "Import" });
  await dialog.getByText("Upload a file", { exact: true }).click();
  await page.evaluate(() => window.longTaskRecorder.start());
  const fileChooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose file" }).click();
  await (await fileChooser).setFiles({ name: "large-import.sql", mimeType: "application/sql", buffer: Buffer.from(sql) });
  await expect(dialog.locator("[data-import-counts]")).toContainText(`${tableCount} tables`, { timeout: 60_000 });
  await dialog.getByRole("button", { name: "Import", exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: 60_000 });
  await expect(tableCount(page)).toContainText(`${tablesBefore + tableCount} tables`, { timeout: 60_000 });
  return page.evaluate(() => window.longTaskRecorder.stop());   // durations of tasks over 50 ms
}
```

The window covers reading the file, the core's `import.parse`, the dialog's counts, `import.apply` and the editor taking in the `changed` event (light index, Tables list, status bar), which is everything that happens on the main thread while the core imports. Test title: `CR-02.2 the main thread never blocks over 50 ms while the core imports a 1 MB SQL file`; `test.setTimeout(240_000)`. Attach and print every attempt's long tasks (count and longest); pass when the last attempt has no task over the budget. The existing `canvas-behavior-pages` helpers already serve the performance tests (`canvas-speed.spec.ts` imports from `../e2e/`).

**3. If it fails.** The attachment says how long the tasks were, not where. Find where with `performance.mark`/`measure` around the suspects in a throwaway commit (or a local `bunx --bun vitest` reproduction of the same code path), then remove the marks. Likely suspects, in order: the Tables list rendering every new row at once (it reloads from the index on `changed`), the light index and render cache taking in hundreds of tables in one synchronous pass, the dialog putting 1 MB of text into a field (an uploaded file should not fill the paste field), and copying the bytes (`bytes.slice(0)` in `CoreSession.parseImport` is one memcpy, cheap). Fix by moving work off the one task (yield between chunks with `await new Promise((resolve) => setTimeout(resolve))`, or render the list in pieces), never by raising the budget. If a fix needs a product change beyond that (a virtual Tables list, say), stop with `Part 10 blocked:` and the measurements.

**4. Ready.** Once every check on the head commit passes (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs`, CodeQL and the three `sql (...)` jobs too), write the description with `gh pr edit 459 --body-file <file in ~/prefetch/dbtablesketch/core-handoff/>`: a short summary of the task (SQL on real databases, the import and export dialogs on the real editor, image export, crash recovery, import speed); the criteria now fully tested, each with its spec or test file (read them from the parts' Handoffs in git history: `git log -p --follow docs/plans/tasks/core-handoff/README.md`); the new CI jobs (`sql (MySQL 8.4)`, `sql (PostgreSQL 15)`, `sql (PostgreSQL 19)`); the decisions that changed the preview (D13, D15) and the accepted image differences (D18); the test plan as plain bullets, no checkboxes; no AI references. Then `gh pr ready 459`.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Write `apps/web/tests/performance/import-speed.spec.ts` as the Code section says (a generated 1 MB SQL file, long tasks measured with a `PerformanceObserver`).
3. If it fails, move the blocking work as the Code section says, and push until it passes.
4. Wait for every check on the head commit (performance, the `sql` jobs and CodeQL too).
5. Write the pull request description: summary, the criteria now fully tested with their spec files, test plan as plain bullets; `gh pr ready <n>`.
6. Commit (`test:[#251] ...`) with Status and Handoff, push, wait for CI.

## Done when

- `import-speed.spec.ts` passes in CI's `performance` job; every check on the head commit passes; the pull request is ready.

## Review before ending

- Handoff lists, for the adviser, every criterion now covered with its test file, and the new required checks (`sql (...)`).
- Tick this part in README Status and rewrite README Handoff.
