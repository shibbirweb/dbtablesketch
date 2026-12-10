# Part 4: End-to-end tests and ready

## Goal

`apps/web/tests/e2e/performance-memory-panel.spec.ts` with tests naming PF-02.1 to PF-02.3, the CHANGELOG line, every check green (performance and CodeQL too), the pull request description and `gh pr ready`.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 3; `docs/plans/acceptance/07-platform.md` lines 54 to 56.
- The files the Code section names, by line range.

## Known facts

- Checked 2026-12-10: `openDiagramFile(page, generateDiagram(tableCount))` opens a generated diagram in the real editor (`apps/web/tests/e2e/canvas-diagrams.ts:42` and `:213`); `openSample(page, "preview")` opens the design preview (`canvas-behavior-pages.ts:21`). A checked menu item has the role `menuitemcheckbox` (pattern: `saving-autosave.spec.ts:29`); the menu bar's buttons sit in `getByRole("navigation", { name: "Menu" })` (`canvas-diagrams.ts:264` to `:270`).
- From parts 2 and 3 (Handoff): the summary is test id `memory-summary` (text like `Core 24 MB, 60 fps`), the popover `memory-details` with nine labelled rows; a null value reads "not available in this browser"; past 80% the summary has `data-warning="true"` and one toast (id `memory-warning`) shows with the buttons "Save to file" and "Names only". The monitor refreshes every 2 s.
- Each Playwright test gets a new browser context, so `localStorage` starts empty (the setting starts off) unless the test reloads its own page.

## Code

- Files:
  - `apps/web/tests/e2e/performance-memory-panel.spec.ts` (new). Helpers inside the file: `turnOnMemoryPanel(page)` (View menu, then `menuitemcheckbox` "Memory and performance"), `memoryRow(page, label)` (the `<dd>` after the `<dt>` with that label in `memory-details`; adjust to the markup part 2 wrote). Tests, real editor unless named:
    1. `PF-02.1 the memory panel is off by default, turned on from View and remembered after a reload`: open `generateDiagram(12)`; `memory-summary` has count 0; turn it on; the summary is visible and the menu item has `aria-checked="true"`; `page.reload()`, `waitForCanvas`; the summary is still visible.
    2. `PF-02.2 the popover shows every metric, with "not available in this browser" where the browser hides one`: `page.addInitScript(() => Object.defineProperty(Navigator.prototype, "deviceMemory", { configurable: true, get: () => undefined }))` before opening; open `generateDiagram(12)`, turn on, click the summary; the Tables row reads `12`; Device memory reads "not available in this browser"; Storage contains " of "; `expect.poll` (5 s) the Frame rate row matches `/\d+ fps/`; Core memory matches `/\d|not available in this browser/` (D4: record in Handoff which one CI's Chromium shows; the test passes on either).
    3. `PF-02.3 past 80% of the storage quota the summary turns amber and one toast suggests a simpler view or Save to file`: `page.addInitScript(() => { StorageManager.prototype.estimate = async () => ({ usage: 850_000_000, quota: 1_000_000_000 }); })` before opening; open, turn on; the summary gets `data-warning="true"`; the toast with the warning text is visible with buttons "Save to file" and "Names only"; click "Names only" (the toast closes; the canvas shows names only, check one table's column rows are gone or the column display reads names, whichever the canvas exposes); wait 2.5 s (one more refresh); no toast with the warning text.
    4. `PF-02.1 the design preview has no memory panel`: `openSample(page, "preview")`; open the View menu; no `menuitemcheckbox` "Memory and performance"; `memory-summary` count 0.
  - `CHANGELOG.md`, under `## [Unreleased]`, `### Added`, first line: `- View > Memory and performance shows how much the browser is using: a summary in the status bar (core memory and frame rate) opens the JS heap, device memory, storage, frame rate and diagram size, with "not available in this browser" where the browser does not tell. Past 80% of a known limit the summary turns amber and a message suggests showing names only or saving to a file.`
  - The pull request description (`gh pr edit 523 --body-file ~/prefetch/dbtablesketch/memory-panel/pull-request.md`): what the panel does, the criteria now covered by tests (PF-02.1, PF-02.2, PF-02.3, with the test files), D3 and D4 in one line each, `Part of #257`, a test plan of plain bullets; then `gh pr ready 523`.
- Pattern to copy: `apps/web/tests/e2e/saving-autosave.spec.ts` (a checked View or File item and a reload).
- Local checks: `bun run check` (format and types of the spec); never run Playwright locally. Push and read the e2e shards with `gh pr checks 523`; a failure in this spec is read with `gh run view --job <id> --log-failed` and fixed.

## Steps

1. `git pull` on `feat/memory-panel`.
2. Follow the Code section.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`test:[#257] end-to-end tests for the memory panel`), push, wait for every check on the commit (e2e shards, performance, CodeQL) and fix what this part broke; then write the pull request description and run `gh pr ready 523`.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
