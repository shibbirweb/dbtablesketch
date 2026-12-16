# Part 2: save to the server, never asked where

## Goal

In server mode a diagram's save place is always the server: Save (the save status, File > Save, Ctrl/Cmd+S) saves through `PUT` and never opens Save as; with no unsaved changes it sends no request and the status stays "All changes saved"; Save as, the first-visit save-place question, the new diagram place choice and the File menu's autosave switch are not shown (D2); the status reads "Saving...", then "Saved" with the time (DM-03.1, DM-03.2).

## Read first

1. This plan's README (Rules, Decisions D2, D4, Handoff).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03.1, DM-03.2, PG-08.8, PG-09.10, PG-11.1, PG-11.3, PG-11.4 and PG-17.2 (what static mode keeps).
3. `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` lines 90 to 260 (options, `isServerStorage`, `savePlace`, `saveStatus`, `hasUnsavedChanges`) and `save`, `#write`, `saveAs`; `save-places.ts` (`SaveStatusPlace`, `describeSaveStatus`, the words).
4. `apps/web/src/lib/features/diagrams/create-diagram-commands.ts` lines 60 to 180 (Save and its toasts, `openSaveAsDialog`, `saveAsInstead`) and `diagram-commands.ts` (which commands the File menu lists).
5. `apps/web/src/lib/features/shell/diagram-editor.svelte`: where the controller is built (`isServerStorage: isServerMode`), the File menu's autosave command (around line 391), `SaveAsDialog` and `FirstVisitDialog` (around lines 1240 to 1270); `apps/web/src/routes/+page.svelte` lines 400 to 460 (the start page's dialogs).
6. `apps/web/src/lib/i18n/en.ts` (`saveStatus`, `saving`, `fileOpen` or the Open menu's words, `storagePersistence` or PG-08.8's note).

## Known facts

1. Checked 2026-12-16 on `3dfa30ef`: in server mode a diagram opened from the server has `savePlace` `server` once `savedAt` is set (server-storage D16); a diagram never saved there has `savePlace` null, so Save opens Save as, whose Browser choice saves to the server through `ServerStorage` (which `POST`s a diagram it has no revision for). That is what the owner saw.
2. D2: in server mode `savePlace` is `server` for every editable diagram, so Save never opens Save as: a diagram the server has (a revision is known) saves with `PUT`, one it does not have yet with `POST` (`ServerStorage.save` already does both). With no unsaved changes, Save sends no request and the status stays "All changes saved" (DM-03.1); the status shows "Saving..." during a save, then "Saved" with the time (DM-03.2; the words the static status uses, without "in this browser").
3. D2: not shown in server mode: File > Save as and its shortcut (Ctrl/Cmd+Shift+S does nothing there, or runs Save, recorded), the "Save as instead" action on Save's failure toasts, the first-visit save-place question (both the start page's and the editor's `FirstVisitDialog`), the File menu's autosave switch (part 3 puts it in Diagram settings), the linked-file items (Unlink file, the file name in the menu). Static mode keeps all of them (its tests must stay green).
4. Words that name the browser as where diagrams live say the server in server mode: File > Open's Browser choice (PG-09.10) reads "This server", PG-08.8's note that the browser may clear saved diagrams is not shown, and toasts such as "Saved in this browser" read "Saved". Find them with `grep -n "browser" apps/web/src/lib/i18n/en.ts` and check each place that shows one in server mode.
5. The start page's New diagram dialog still asks for a place in server mode until part 5 replaces it with the launchpad; leave it to part 5.

## Code

Files: `apps/web/src/lib/features/diagrams/{diagram-storage-controller.svelte.ts, diagram-storage-controller.svelte.test.ts, save-places.ts, save-places.test.ts, create-diagram-commands.ts, diagram-commands.ts}`, `apps/web/src/lib/features/shell/diagram-editor.svelte` (and the menu bar component if the menu items live there), `apps/web/src/routes/+page.svelte` (the first-visit question), `apps/web/src/lib/i18n/en.ts`, this plan's README.

1. The controller (fact 2): in server mode `savePlace` is `server` whenever the diagram is open and editable; `save()` writes through the adapter; no request without unsaved changes. Unit tests (`DM-03.1`, `DM-03.2`) with part 5 of server-storage's `fakeDiagramServer`: a never-saved diagram's Save sends one `POST` and no dialog opens; a second Save with no changes sends nothing; a Save after an edit sends one `PUT` with the remembered revision; the status words in order.
2. The hidden UI (fact 3) and the words (fact 4), each behind `isServerMode`; a test per hidden command where the command registry is tested, and the static tests unchanged.
3. Handoff: what part 3 needs (the File menu's autosave switch is gone in server mode; the timer's options) and what part 7's Playwright should check on the server build.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-03.1 and DM-03.2 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
