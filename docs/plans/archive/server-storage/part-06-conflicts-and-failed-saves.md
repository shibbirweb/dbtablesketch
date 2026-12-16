# Part 6: revision conflicts and failed saves in the editor

## Goal

A 409 `revision_conflict` pauses autosave and shows "This diagram was changed in another tab or browser." with Reload and Save as a copy; a network error or a 5xx shows "Not saved" with the reason, keeps the changes and tries again at the next autosave or Save; closing the tab with unsaved changes asks first. Playwright against the server opens one diagram in two pages for the conflict.

## Read first

1. This plan's README (Rules, Decisions D13 to D18, Handoff: part 5's adapter and problems).
2. `docs/plans/acceptance/07-platform.md`, SV-06.10 and SV-06.11; `docs/plans/acceptance/02-diagrams-and-storage.md`, PG-08.4 and DM-03.2 (context: DM-03.2 is a later task, keep its wording possible).
3. `apps/web/src/lib/storage/{server-storage.ts, storage-adapter.ts}` (`StorageError.storedRevision`, the problems).
4. `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` (state lines 125 to 160, `savePlace`, `saveStatus`, `canAutosave`, `#autosave`, `#write`, `openSaved`) and `save-places.ts` (`SaveStatus`, `describeSaveStatus`).
5. `apps/web/src/lib/features/diagrams/create-diagram-commands.ts` lines 120 to 175 (Save's result toasts) and 210 to 265 (Make a copy, `makeDiagramCopy`), `make-diagram-copy.ts` lines 1 to 70.
6. `apps/web/src/lib/features/diagrams/file-changed-dialog.svelte` (the dialog pattern to copy) and `apps/web/src/lib/features/shell/diagram-editor.svelte` lines 620 to 640, 715 to 760, 1195 to 1215 (the save status, `beforeNavigate` and PG-08.4, where the file changed dialog renders).
7. `apps/web/src/lib/i18n/en.ts` (`storageProblems`, `saving`, `saveStatus`).
8. `apps/web/tests/server/diagrams-saving.spec.ts` (part 5's Playwright steps on the server build).

## Known facts

1. Checked 2026-12-16 on `cc4085b`: a failed save leaves `controller.storageProblem` (`conflict`, `offline` or `failed`) and `#hasUnwrittenChanges` true, so `hasUnsavedChanges` stays true; the thrown `StorageError` holds `storedRevision` for a conflict, which the controller does not keep yet. `messages.storageProblems.conflict` is SV-06.10's sentence; `failed` still says "Browser storage did not work", wrong for the server.
2. PG-08.4's close-tab question already exists: `beforeNavigate` cancels an unloading navigation while `controller.hasUnsavedChanges`, so the browser asks. SV-06.11's last clause needs a server-build test (Playwright: `page.close({ runBeforeUnload: true })` with a `dialog` listener expecting `beforeunload`), not new code, as long as a failed save keeps the changes unsaved.
3. Conflict (SV-06.10): the controller keeps a `conflict` state (for example `conflictQuestion = $state(... | null)`); while it is set `canAutosave` is false, so autosave pauses; a new dialog `revision-conflict-dialog.svelte` (props only, as `file-changed-dialog.svelte`) shows `messages.storageProblems.conflict` with Reload and Save as a copy. Reload opens the stored version (`openSaved(diagramId)`, dropping this tab's changes and its recovery draft) and clears the question; Save as a copy runs `makeDiagramCopy` (the copy gets new ids and a new diagram id; it is created on the server with `POST` through `ServerStorage`) and opens it. Neither choice writes the conflicting diagram, so the server keeps the other tab's document until a choice is made. Closing the dialog without a choice keeps the question (it is reachable again from the save status); record the behavior.
4. Not saved (SV-06.11): `SaveStatus` gains a kind for a failed server save (for example `{ kind: "not_saved", reason }`), shown in the top bar as "Not saved" with the reason as its hint (`messages.storageProblems.offline`, or the server's message for `failed`, never "Browser storage"); it clears at the next successful save. A failed save is tried again by the next autosave or Save: also when nothing else changes, so after an `offline` or `failed` autosave the controller asks the timer for another try after its longest wait (20 s) while autosave is on, recorded. Static mode's wording and behavior stay as they are.
5. Playwright on the server build (`apps/web/tests/server/`): the conflict with two pages on one diagram (both open it at revision 1; the first edits and saves; the second edits and saves and sees the dialog; `page.request.get` shows the server still holds the first page's document; Reload in the second shows the first page's edit; a second run of the steps picks Save as a copy and finds a new `/d/<id>` with the second page's edit and the list holding both). Failed saves with `page.route("**/api/diagrams/*", ...)`: `route.abort()` gives "Not saved" with the offline reason, a `500` the server's message; after `page.unroute`, the next autosave or Save succeeds and the status reads saved.

## Code

Files: `apps/web/src/lib/features/diagrams/{diagram-storage-controller.svelte.ts, diagram-storage-controller.svelte.test.ts, save-places.ts, save-places.test.ts, autosave-timer.ts, create-diagram-commands.ts}`, new `apps/web/src/lib/features/diagrams/revision-conflict-dialog.svelte`, `apps/web/src/lib/features/shell/{diagram-editor.svelte, editor-top-bar.svelte}` if the status needs it, `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/server/diagrams-conflicts.spec.ts`, this plan's README.

1. The controller's conflict state and its two answers (fact 3); `canAutosave` false while it is set; unit tests with part 5's `fakeDiagramServer` (a 409 sets the question and stops autosave; Reload loads the stored revision and clears it; Save as a copy creates a new diagram and leaves the stored one unchanged).
2. The failed-save status and retry (fact 4), with unit tests on a fake clock (an `offline` autosave is tried again after 20 s without new edits; a later success clears "Not saved").
3. The dialog and the top bar in `diagram-editor.svelte`; Save's toasts in `create-diagram-commands.ts` say the server's reason in server mode and open the conflict dialog for `conflict` instead of a toast.
4. `diagrams-conflicts.spec.ts` (fact 5; titles start with `SV-06.10` or `SV-06.11`), plus the close-tab question after a failed save (fact 2). Never run locally.

## Steps

1. `git pull` on `feat/server-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-06.10 and SV-06.11 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
