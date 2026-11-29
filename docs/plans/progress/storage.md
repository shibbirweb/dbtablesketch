# Static mode storage (PG-08 #247, PG-09 #248, DM-04 #111, PG-10 #249)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/storage` |
| **Branch** | `feat/storage` |
| **Owned folders** | `apps/web/` except `apps/web/src/lib/core/` (mainly `apps/web/src/lib/storage/`, `apps/web/src/lib/features/diagrams/`, the File menu and the routes), new pages in `docs/wiki/`, `CHANGELOG.md`; `apps/web/package.json` and `bun.lock` for `fake-indexeddb` (adviser approved) |
| **Pull request** | #346 (PR 1) and #350 (PR 2) merged; PR 3 work pushed as branch `feat/storage-unsaved-changes` (no pull request) |
| **Status** | handed off to the main folder (owner decision 2026-11-30: single folder, worktrees close) |

## Next up (handoff to the main folder)

The worktree closes after #350 merges. Continue from branch `feat/storage-unsaved-changes` (pushed, no pull request). #350 is merged, and `develop` is merged into the branch. It holds the PR 3 work below: merge `develop` again if it moved, then open PR 3 into `develop`.

### PR 3: done on `feat/storage-unsaved-changes`

- `CoreSession` (`apps/web/src/lib/state/core-session.svelte.ts`): `apply(label, operations)`, `undo()`, `redo()`, `summary()` (`diagram.summary`), and `serialize({ markSaved })`, which sends `mark_saved`.
- Tab lock, PG-08.6:
  - `apps/web/src/lib/storage/tab-lock.ts` (`TabLock`): a Web Lock named `dbtablesketch-diagram-<id>` taken with `ifAvailable`. "Edit here" takes it with `steal`. A `BroadcastChannel` (`dbtablesketch-tab-locks`) tells the other tab, which also sees its lock request rejected.
  - `features/diagrams/diagram-tab-lock.svelte.ts` (`DiagramTabLock`, `isEditingHere`).
  - In the editor: a read-only banner with Edit here. Save, Save to file and Diagram settings are disabled while another tab edits. Edit here reloads the saved diagram.
  - Playwright: the PG-08.6 test in `tests/e2e/unsaved-changes-and-tabs.spec.ts` passes. There is no unit test for `TabLock` yet (it would need a fake LockManager).
- Leave prompt, PG-08.4:
  - `beforeNavigate` in `features/shell/diagram-editor.svelte`. When the tab closes or reloads, the browser asks (`navigation.cancel()` with `willUnload`). In-app navigation opens `features/diagrams/leave-without-saving-dialog.svelte` (Stay, Leave without saving, Save and leave).
  - Three PG-08.4 Playwright tests pass.
- Diagram settings, name only:
  - `features/diagrams/diagram-settings-dialog.svelte`, opened from File > Diagram settings (Mod+,). It applies `diagram.update` through the core, as one undo step and unsaved until Save.
  - This is the only real edit the editor can make, so the PG-08.3 and PG-08.4 tests use it.
- Recovery drafts, PG-08.3:
  - `DiagramStorageController` gets `recoveryDrafts`. `noteChange()` schedules the `DraftWriter` (1 s debounce, `serialize({ markSaved: false })`). `flushDraft()` runs on `pagehide` and when the page is hidden.
  - On open, a draft newer than the saved time (or for a diagram never saved here) sets `recoveryDraft`. `restoreRecoveryDraft()` opens it, still unsaved; `discardRecoveryDraft()` drops it. Save removes the draft.
  - The editor writes a draft after every revision while the diagram is dirty and this tab edits it. It offers Restore or Discard in a banner, and also on the not-found page, for a file that was opened but never saved.
  - The Vitest PG-08.3 controller test passes.
- `DiagramFileCommands` is renamed to `DiagramCommands` (`features/diagrams/diagram-commands.ts`, `create-diagram-commands.ts`) and now includes `openSettings`.
- Checked on the branch: 49 Vitest app tests, the 15 Playwright tests in `open-and-save` and `unsaved-changes-and-tabs`, typecheck and lint all pass.

### PR 3: left

1. A Playwright test for PG-08.3: open the blog fixture, Save, rename in Diagram settings, wait for the 1 s draft, close the page with `runBeforeUnload: false`, open `/d/<id>` in a new page of the same context, click "Restore changes", and expect the renamed title plus "unsaved changes". Then tick PG-08.3, PG-08.4 and PG-08.6 with the PR number and recount the README status line.
2. The title follows the core: today `controller.rename` sets `diagramName` itself. Refresh it from `session.summary()` on the core's `changed` events, so undo and redo of a rename update the title. Edit > Undo and Redo still go to the design preview's `PreviewDiagram`; route them to `session.undo()` and `redo()` for real documents.
3. Make a copy, DM-04: needs new ids, so use the core's clipboard from #349 (check `09-core-interface.md`, Tools and Clipboard: copy everything in this session). Start a second core session with `new` ("Copy of <name>", same dialect), `apply` the paste, Save it to browser storage, then go to its `/d/<id>`. DM-04.2 (append into another local diagram, name clashes as in IM-03) needs `import.parse` and `import.apply`.
4. New diagram on the list: a dialog for name and dialect, then core `new`, Save, and open it. The list's New button still shows "not built yet".
5. Docs and changelog: add the tab lock, the leave prompt, recovered changes and Diagram settings to `docs/wiki/editor/saving.md`, add CHANGELOG lines, and mention `DiagramTabLock` and the drafts in `11-ui-architecture.md` (Saving and recovery).

### After PR 3

- PG-10:
  - PG-10.1: a deep link `/dbtablesketch/app/d/<id>` loads the editor. `apps/web/tests/e2e/app-shell.spec.ts` covers `?route=`; add a saved diagram's deep link.
  - PG-10.2: no calls to other servers. Prefetch the on-demand code after start (the core worker chunk) so the app works offline once loaded, and test it with the network blocked in Playwright.
  - PG-10.3: Help > About with version, channel, source code and docs links (`appVersion`, `appChannel`, `sourceCodeUrl` and `docsUrl` in `apps/web/src/lib/app-info.ts`).
- PG-09.4 end to end: open `packages/file-format/fixtures/newer/blog-version-2.dbts.json`. `CoreSession.isReadOnly` and `warnings` are already set, and Save and Save to file already refuse (Vitest). Add a read-only banner with the warning and a Playwright test. The core-level refusal test belongs to ts-core and is already merged.
- PG-09.1: tick it once `.sql` opens through SQL import. `checkOpenedFile` in `features/diagrams/opened-files.ts` refuses `.sql` with "opens once SQL import is ready".

### Gotchas

- Run the website end-to-end tests against your own build on a free port: `PAGES_BASE_PATH=/dbtablesketch bun ../scripts/build-pages-site.ts`, then `bun scripts/serve-pages-site.ts out 4194 /dbtablesketch`, then `SITE_URL=http://127.0.0.1:4194/dbtablesketch/ bun ../scripts/run-exclusive.ts bunx playwright test`. Otherwise `reuseExistingServer` may test whatever already serves port 4174.
- Menu items' accessible names include their shortcut ("SaveCtrl+S"): match them with anchored patterns.
- axe's `region` rule fails while a Bits UI menu is still closing: wait for `[data-bits-floating-content-wrapper]` to be gone before analysing.
- The acceptance README count line conflicts whenever another pull request ticks criteria: recount after every `develop` merge.

## Update log

- 2026-11-30: feat:[#247] StorageAdapter port, BrowserStorage over IndexedDB (summaries and documents in one transaction, rename keeps every field, delete also drops the recovery draft), recovery drafts store and debounced DraftWriter, `full` and `blocked` storage errors, the diagram list reading browser storage (newest first, dialect, table count, saved time, rename, delete with confirmation, a message when storage is blocked) next to the sample diagram; Vitest tests with fake-indexeddb, Playwright tests seeding IndexedDB; user docs page `docs/wiki/editor/saving.md`.
- 2026-11-30: chore:[#247] merged `develop` (#341 Vitest setup, #342 app unit tests in the acceptance reports, #343 the TypeScript core); 33 unit and 37 end-to-end app tests pass after the merge.
- 2026-11-30: docs:[#247] opened #346 into `develop`; ticked PG-08.2 (PG-08 In progress, 27 / 262 criteria ticked).
- 2026-11-30: chore:[#247] merged `develop` after #344 (website, WS-03.1 to WS-03.3); kept both CHANGELOG lines and recounted the acceptance status line (30 / 262).
- 2026-11-30: docs:[#247] moved the docs page to `docs/wiki/editor/saving.md` (07-site.md layout) and, as a one-off approved by the adviser, listed it in the sidebar (`editor` in `docs/wiki/meta.json`, new `docs/wiki/editor/meta.json`), so the WS-03.2 sidebar test passes.
- 2026-11-30: docs:[#247] opened the "Using the editor" sidebar folder by default (`defaultOpen` in `docs/wiki/editor/meta.json`), so the site's WS-03.2 sidebar test sees the saving page.
- 2026-11-30: feat:[#248] CoreSession (rune state class on CoreClient: capabilities, document id, read-only, warnings, revision, dirty, history, issues, counts), DiagramStorageController (open from browser or file, Save, Save to file, unsaved changes kept when a write fails), FileStorage (File System Access open and write-back, save picker, input and download fallbacks, dropped files with handles), File > Open, Save and Save to file with shortcuts, the list's Open file button and drop to open, the editor loading the real document with loading, not-found and failed states; Svelte plugin in `apps/web/vitest.config.ts` (adviser approved); 11-ui-architecture.md State table updated; docs page and CHANGELOG updated. Not pushed yet.
- 2026-11-30: chore:[#248] merged `develop` after #346 (PR 1) and #349 (diagram.summary, serialize mark_saved). The list summary and the editor title now come from the core's `diagram.summary`; `describeDiagramFile` is only the quick check that gives an opened file its id. Shared-file edits approved by the adviser: `"#lib/core"` in `apps/web/package.json` imports, and the website's WS-01.3 deep-link tests now use the sample diagram (`/app/d/online-shop`). The list's axe test waits for the closing actions menu before checking.
- 2026-11-30: docs:[#248] opened #350; ticked PG-08.1, PG-08.5, PG-09.2 and PG-09.3 (PG-09 In progress).
- 2026-11-30: chore:[#248] merged `develop` after #348 (website, WS-05.1 and WS-06.1); recounted the acceptance status line (36 / 262).
- 2026-11-30: chore:[#247] merged `feat/storage` (PR 2) into the local PR 3 branch `feat/storage-unsaved-changes`; kept both CoreSession additions (apply, undo, redo and summary).
- 2026-11-30: chore:[#247] merged `feat/storage` again (develop after #348) into the local PR 3 branch.
- 2026-11-30: feat:[#247] PR 3 work on `feat/storage-unsaved-changes`: tab lock with read-only banner and Edit here (PG-08.6), leave-without-saving prompt (PG-08.4), Diagram settings (rename through the core), recovery drafts with `serialize { mark_saved: false }` (PG-08.3, Vitest); pushed as a branch for the main folder with the handoff above (owner decision: single folder).
- 2026-11-30: chore:[#247] merged `develop` (with #350) into `feat/storage-unsaved-changes` and pushed it for the main folder.
