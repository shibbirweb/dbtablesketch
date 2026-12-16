# Part 7: saving on the server build, and the pull request ready

## Goal

Playwright on the server build for the save status and saving end to end (DM-03.2: "Saving...", "Saved" with the time, "not saved", the conflict choice) and whatever the earlier parts left to a page test; the `CHANGELOG.md` lines; the pull request description and `gh pr ready`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03 and DM-07.
3. `apps/web/tests/server/diagrams-conflicts.spec.ts` (its helpers: `failSaves`, `stopFailingSaves`, `isOnlineShopSave`, `storedDiagram`, `renameDiagram`, the `saved-state` test id, the SV-06.10 and SV-06.11 tests to copy), `diagram-steps.ts`, `server-fixture.ts`, `diagrams-leaving.spec.ts` (part 4's Diagram settings Autosave steps).
4. `apps/web/src/lib/i18n/en.ts`, `saveStatus` and `diagramSettings` (part 3's Autosave strings); `CHANGELOG.md`, `## [Unreleased]`.

## Known facts

1. The CHANGELOG says only what works: on a self-hosted server, diagrams save to the server without asking where, autosave per diagram in Diagram settings, and New diagram creates the diagram on the server (empty, from SQL or from a file).
2. Every criterion of the task already has a Vitest or Playwright test named for it except DM-03.2's Playwright side: one Vitest DM-03.2 test exists (`diagram-storage-controller.svelte.test.ts`), but the criterion says "Playwright on the server build". The SV-06.10 and SV-06.11 Playwright tests check the same states under their own IDs; this part adds tests named DM-03.2 in a new spec, reusing their helpers (move shared ones into `diagram-steps.ts` when two specs need them; do not change what the SV tests check).
3. The status words are lower case on screen (`saving...`, `saved <time>`, `not saved`, `unsaved changes`); the criterion's capitals are the plan's wording, not the UI's.
4. Part 3 asked for a Playwright check of Diagram settings' Autosave on the server build (DM-05.6): checked with 20 seconds on a new diagram; unchecking it, Apply, then an edit leaves "unsaved changes" with no `PUT`. Part 4's `diagrams-leaving.spec.ts` already unchecks it; add the DM-05.6 test only if no server test names DM-05.6 yet (`grep -rn "DM-05.6" apps/web/tests`).
5. Left as it is (part 6's note): the start page's Open file button in server mode still opens a file in the editor; DM-07 does not name it.

## Code

1. New `apps/web/tests/server/diagrams-save-status.spec.ts` (each test on its own fresh server):
   - `DM-03.2 the save status reads unsaved changes, saving..., then saved with the time`: open the stored online shop, hold the next `PUT` with `page.route` (continue it after the check), rename, press Ctrl/Cmd+S; expect `saved-state` `unsaved changes` before the save, `saving...` while it is held, then `/^saved /` after it answers 200, and the server at revision 2.
   - `DM-03.2 a failed save shows not saved with the reason`: as SV-06.11's 500 case, checked under DM-03.2.
   - `DM-03.2 a conflict shows the Reload or Save as a copy choice`: as SV-06.10's first test (another `PUT` through `page.request` moves the revision on), checked under DM-03.2: the dialog with both buttons.
2. If no server test names DM-05.6 (Known fact 4), add `DM-05.6 Diagram settings on the server build shows Autosave on with 20 seconds, and turning it off stops saving` to the same spec, with a static mode counterpart only if an e2e test does not already check that static mode's Diagram settings has no Autosave.
3. `CHANGELOG.md`, under `## [Unreleased]` / `### Added`, two bullets after the existing self-hosted ones (read them first: the server saving line from SV-06 already says diagrams save to the server; extend, do not repeat):
   - `- On a self-hosted server, Save never asks where: every diagram is saved on the server. Each diagram has its own autosave in Diagram settings, on with 20 seconds for a new diagram, or 1 minute, 5 minutes or off; with autosave on, leaving the editor saves first, and with it off you are asked to save.`
   - `- On a self-hosted server, New diagram asks how to start: empty, from SQL (the editor opens with Import) or from a .dbts.json file, and creates the diagram on the server before the editor opens. Dropping an SQL or diagram file on the start page starts the same way.`
   Adjust a word only where the code behaves differently, and say so in Handoff.
4. The pull request #773 description (`gh pr edit 773 --body-file ...`, a file in `~/prefetch/dbtablesketch/server-saving/`): a short summary of the seven parts by criterion (DM-03.1 to DM-03.7, DM-05.6, DM-07.1 to DM-07.6), the decisions D1 to D8 in one line each, the test plan as plain bullets (no checkboxes), no "Closes #110", "#107" or "#112" (the adviser ticks and closes at the fold). Then `gh pr ready 773` once every check on the head commit passes.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-03.2 Playwright tests pass in CI, every check on the head commit passes and pull request #773 is ready for review.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
