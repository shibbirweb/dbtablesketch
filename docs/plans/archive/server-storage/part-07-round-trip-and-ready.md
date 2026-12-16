# Part 7: a saved diagram reopens the same, and the pull request ready

## Goal

Playwright on the server build edits the online shop diagram (adds a table, renames a column, moves a table), saves, reloads and finds all three (the Playwright half of SV-06.8); the `CHANGELOG.md` line; the pull request description and `gh pr ready`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: parts 5 and 6's steps and helpers).
2. `docs/plans/acceptance/07-platform.md`, SV-06.8.
3. `apps/web/tests/server/diagram-steps.ts` (`storeOnlineShop`, `openOnlineShopFromServer`, `storedDiagram`) and `diagrams-saving.spec.ts` (a signed-in page on its own server).
4. The steps the static e2e tests use for the three edits, read only the lines named: `apps/web/tests/e2e/canvas-behavior.spec.ts` lines 642 to 700 (CV-11.1 and TB-01.3: adding a table and naming it), 387 to 420 (SE-01.4: dragging a table), `selection-undo-redo.spec.ts` lines 111 to 140 (SE-04.1: renaming a column), and the helpers they import from `canvas-behavior-pages.ts`.
5. `CHANGELOG.md` lines 1 to 15 (the Unreleased section's style).

## Known facts

1. Checked 2026-12-16 on `4ef55df`: `diagram-steps.ts` posts the online shop fixture and opens `/d/<id>` on the server build; `storedDiagram` reads the stored document back through `page.request`. The real editor on the server build is the same editor the static e2e tests drive, so their steps work there once the diagram is open.
2. SV-06.8's Playwright half: add a table (named, for example `audit_log`), rename a column of an existing table (for example `customers.email` to `email_address`), move a table by a drag, then Save (Ctrl/Cmd+S or the save status) and wait for "saved"; reload the page; the table, the renamed column and the table's new position (its box within a pixel or two, or the stored layout's `x`, `y`) are all there. Check the stored document too (`storedDiagram`), so the test proves the server kept them, not a recovery draft. Its title starts with `SV-06.8`.
3. The Rust half of SV-06.8 is part 3's (`tests/diagram_list.rs`).
4. The `CHANGELOG.md` line, under `### Added`, for users: on a self-hosted server, diagrams are saved to the server (autosave after a second of quiet, and at once when the tab is hidden), reopen the same after a reload or a restart, and a change made in another tab or browser asks to reload or to save a copy instead of overwriting it; a failed save shows "not saved" with the reason and is tried again.
5. The pull request (#747) description: what SV-06 adds (the API, both databases, thumbnails, the editor's saving, conflicts and failed saves), the criteria now tested (SV-06.1 to SV-06.14, SV-07.6), the decisions worth a reviewer's eye (D7 the wire shape, D8 the body limit, D13 the revision in the adapter, D19 to D21 conflicts and retries), what is left to later tasks (Save as in server mode still offers This device, Browser and Download; the dashboard is DM-01; the thumbnail upload from the editor is DM-01.6), and a test plan as plain bullets. Then `gh pr ready 747`.

## Code

Files: new `apps/web/tests/server/diagrams-round-trip.spec.ts` (and `diagram-steps.ts` if a step is shared), `CHANGELOG.md`, this plan's README.

1. `diagrams-round-trip.spec.ts` (fact 2), reusing the static tests' steps rather than new selectors where they fit; never run locally.
2. The `CHANGELOG.md` line (fact 4).
3. Wait for every check on the head commit (32), write the description (fact 5) with `gh pr edit 747 --body-file`, run `gh pr ready 747`.

## Steps

1. `git pull` on `feat/server-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-06.8 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
