# Part 4: leaving the editor, and one save at a time

## Goal

Leaving the editor inside the app (the logo, File > Close) with unsaved changes saves first when autosave is on and asks Save, Don't save or Cancel when it is off, as PG-08.7; autosave sends one save at a time, and edits made while a save runs go in the next save with the revision the first one answered, so a burst of edits never gives a 409 from the same tab (DM-03.6, DM-03.7).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03.6, DM-03.7 and PG-08.7.
3. `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts`: `save()` (about line 539), `#write` (561 to 633), `#keepStorageProblem`, `canAutosave`, `#autosave`, `saveWhenHidden`, `hasUnsavedChanges`, `#hasNothingToSaveOnServer`; `autosave-timer.ts` (`#fire`, `saveNow`).
4. `apps/web/src/lib/features/shell/diagram-editor.svelte`, lines 740 to 790 (`beforeNavigate`, `leave`, `saveAndLeave`) and the `LeaveWithoutSavingDialog` at about line 1322.
5. `apps/web/src/lib/storage/server-storage.ts` (`#revisions`, the `PUT` with `base_revision`).
6. Tests to copy: `diagram-storage-controller.svelte.test.ts` (`fakeDiagramServer` at about line 253, which answers 409 for a stale `base_revision` and records `saves`; the DM-03.2 and DM-03.3 tests at about line 1164); `apps/web/tests/server/diagrams-saving.spec.ts` and `diagram-steps.ts` (`storeOnlineShop`, `openOnlineShopFromServer`); `apps/web/tests/e2e/unsaved-changes-and-tabs.spec.ts` lines 100 to 185 (the PG-08.7 ways back: File > Close and the logo).

## Known facts

1. `AutosaveTimer` already runs one save at a time (`#isSaving`, a rerun when a timer fires during a save); DM-03.7's test delays the first response and checks the second save's `base_revision`.
2. The gap (part 3's Handoff): a manual `save()` and the timer's `#autosave` can overlap, since only the timer keeps one save at a time. Two `PUT`s then leave with the same `base_revision`, and the second gets 409 from this very tab. `ServerStorage` updates its remembered revision when a `PUT` answers, so a save that starts after the previous one answered sends the new revision: the fix is ordering, not revision handling.
3. `session.serialize()` marks the session saved when the bytes are taken, so edits made while a `PUT` runs make `isDirty` true again and the next save sends them. A failed save sets `#hasUnwrittenChanges`.
4. Today `beforeNavigate` cancels every in-app navigation with unsaved changes and opens the leave dialog, in both modes. Static mode must stay exactly as it is (PG-08.7's e2e tests). In server mode, autosave on or off is `controller.canAutosave` (part 3).
5. Closing or reloading the tab (`navigation.willUnload`) is SV-06.9 and SV-06.11's, not this part's: leave it as it is.

## Code

1. Controller, one save at a time in server mode (DM-03.7): split `#write` into a queue and the write itself.
   ```
   #saveQueue: Promise<void> = Promise.resolve();

   async #write(options): Promise<SaveResult> {
     if (!this.#isServerStorage) return this.#writeNow(options);   // static mode unchanged
     const previous = this.#saveQueue;
     let release!: () => void;
     this.#saveQueue = new Promise((resolve) => (release = resolve));
     try {
       await previous;
       // checked again after waiting, as save() checks before:
       if (this.conflictQuestion !== null) return { ok: false, reason: "storage", problem: "conflict" };
       if (this.#hasNothingToSaveOnServer) return { ok: true, fileProblem: null };
       if (options.isAutosave && !this.canAutosave) return { ok: true, fileProblem: null };
       return await this.#writeNow(options);
     } finally { release(); }
   }
   ```
   `#writeNow` is today's `#write` body, unchanged. Keep `isSaving` true from the first queued save until the queue is empty only if the status words need it; otherwise leave `isSaving` as `#writeNow` sets it. Add a getter or method the editor can await: `waitForSaves(): Promise<void>` returning `this.#saveQueue`.
2. Controller, saving before leaving (DM-03.6):
   ```
   /** Server mode with autosave on: saves what is unsaved before the editor is left; true when nothing unsaved is left. */
   async saveBeforeLeaving(): Promise<boolean> {
     this.#autosaveTimer.cancel();
     await this.waitForSaves();
     if (this.hasUnsavedChanges) await this.#write({ isAutosave: true });
     return !this.hasUnsavedChanges;
   }
   get savesBeforeLeaving(): boolean { return this.#isServerStorage && this.canAutosave; }
   ```
3. `diagram-editor.svelte`, `beforeNavigate`: for an in-app navigation (`!navigation.willUnload && navigation.to`) when `controller.savesBeforeLeaving` and (`controller.hasUnsavedChanges` or `controller.isSaving`): cancel it, then `void saveThenLeave(navigation.to.url)`, which awaits `controller.saveBeforeLeaving()` and on `true` sets `isLeaveConfirmed` and `goto(url)`; on `false` (the save failed or a conflict question is waiting) sets `pendingLeaveUrl = url`, so the existing dialog asks Save, Don't save or Cancel. Guard against a second click while it runs (an `isSavingBeforeLeaving` flag, as `isAnsweringConflict`). Every other case keeps today's code path (static mode, server mode with autosave off).
4. Vitest in `diagram-storage-controller.svelte.test.ts`, with `fakeDiagramServer` given a way to hold a `PUT`'s answer (for example `server.holdNextSave()` returning a `release()`):
   - `DM-03.7 a Save and an autosave never overlap: edits made during a save go in the next save with the revision the first answered`: open with autosave on, edit, start `save()`, hold its answer, edit again, fire the autosave (`saveWhenHidden()` or the fake clock), check only one `PUT` is out, release, await both; expect two saves with `baseRevision` 1 then 2, no 409, no conflict question, `hasUnsavedChanges` false.
   - `DM-03.7 a burst of edits during a slow save gives one more save, not a 409`.
   - `DM-03.6 saveBeforeLeaving saves unsaved changes when autosave is on and waits for a running save` and `DM-03.6 savesBeforeLeaving is false with autosave off and in static mode`.
5. Playwright, new `apps/web/tests/server/diagrams-leaving.spec.ts` (each test on its own fresh server, steps from `diagram-steps.ts`): for each way back (File > Close, the top bar logo, as `unsaved-changes-and-tabs.spec.ts` names them):
   - `DM-03.6 <way> with autosave on saves first and goes back to the start page with no question`: open the stored online shop (autosave 20), make an edit, use the way back at once; expect no leave dialog, the start page, and the server's diagram (`GET /api/diagrams/<id>` through `page.request`) holding the edit with revision 2.
   - `DM-03.6 <way> with autosave off asks Save, Don't save or Cancel`: turn Autosave off in Diagram settings, Apply, make an edit, use the way back; expect the leave dialog with its three buttons; Cancel stays in the editor.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-03.6 and DM-03.7 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
