# Part 2: Offline feature tour

## Goal

An e2e tour of the Phase 1 features with the network blocked after load (tables, columns, lines, groups, notes, undo, save to browser storage, Save as > Download, open a `.dbts.json` and an `.sql` file, the import dialog, SQL and image export, presentation, the command palette, back to the list and open again), and a test that records every request during a session and finds none outside the app's own origin. Anything the tour shows is still fetched on demand gets loaded ahead the way part 1 does (PG-10.2).

## Read first

- `README.md` (rules, D3) and Handoff from part 1.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 69 (PG-10.2).
- The files the Code section names.

## Known facts

- Checked 2026-12-06 on `7867c66`: helpers for these steps already exist in `apps/web/tests/e2e/` (`canvas-behavior-pages.ts`, `diagram-files.ts`, `device-files.ts`, `browser-storage.ts`, `saving-editor-pages.ts`); `docsUrl` and `sourceCodeUrl` (`apps/web/src/lib/app-info.ts`) are links the user clicks into a new tab, not requests the app makes.

## Code

To be written just before this part starts.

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
