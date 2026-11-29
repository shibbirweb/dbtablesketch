# Static mode storage (PG-08 #247, PG-09 #248, DM-04 #111, PG-10 #249)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/storage` |
| **Branch** | `feat/storage` |
| **Owned folders** | `apps/web/` except `apps/web/src/lib/core/` (mainly `apps/web/src/lib/storage/`, `apps/web/src/lib/features/diagrams/`, the File menu and the routes), new pages in `docs/wiki/`, `CHANGELOG.md`; `apps/web/package.json` and `bun.lock` for `fake-indexeddb` (adviser approved) |
| **Pull request** | #346 merged (PR 1); #350 (PR 2: open, Save, Save to file), CI running |
| **Status** | in review (#350) |

## Next up

1. PR 2 (#350): wait for CI and the adviser.
2. PR 3 (local branch `feat/storage-unsaved-changes`, not pushed; moved onto `feat/storage` after PR 2 merges): tab lock with read-only banner and Edit here (PG-08.6; its e2e test still fails on a disabled-menu check), the leave-without-saving prompt (PG-08.4, tests pass), Diagram settings (rename through the core), then recovery drafts with `serialize { mark_saved: false }` (PG-08.3), Make a copy (DM-04) and New diagram.
3. PR 4: PG-10 deep links, offline after load, Help > About.
4. PR 5: PG-09.4 end to end; PG-09.1 for `.sql` once SQL import exists.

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
