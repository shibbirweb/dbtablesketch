# Static mode storage (PG-08 #247, PG-09 #248, DM-04 #111, PG-10 #249)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/storage` |
| **Branch** | `feat/storage` |
| **Owned folders** | `apps/web/` except `apps/web/src/lib/core/` (mainly `apps/web/src/lib/storage/`, `apps/web/src/lib/features/diagrams/`, the File menu and the routes), new pages in `docs/wiki/`, `CHANGELOG.md`; `apps/web/package.json` and `bun.lock` for `fake-indexeddb` (adviser approved) |
| **Pull request** | #346 (PR 1: StorageAdapter, IndexedDB, diagram list), CI running |
| **Status** | in review (#346) |

## Next up

1. PR 1 (#346): wait for CI and the adviser. It has the StorageAdapter port, BrowserStorage (IndexedDB), recovery drafts store and writer, storage errors, and the real diagram list with rename and delete (PG-08.2 ticked; PG-08.1, .3 and .5 have storage-level tests and are ticked once Save, the drafts and the storage message run in the editor).
2. PR 2: Open, drag and drop, the list's Open button and Save to file (PG-09.1 to PG-09.3), on the core's `open` and `serialize` (#343).
3. PR 3: Save in the editor (PG-08.1, .3, .5), the unsaved-changes prompt (PG-08.4), the tab lock (PG-08.6), Make a copy (DM-04).
4. PR 4: PG-10 deep links, offline after load, Help > About.
5. PR 5: PG-09.4 end to end.

## Update log

- 2026-11-30: feat:[#247] StorageAdapter port, BrowserStorage over IndexedDB (summaries and documents in one transaction, rename keeps every field, delete also drops the recovery draft), recovery drafts store and debounced DraftWriter, `full` and `blocked` storage errors, the diagram list reading browser storage (newest first, dialect, table count, saved time, rename, delete with confirmation, a message when storage is blocked) next to the sample diagram; Vitest tests with fake-indexeddb, Playwright tests seeding IndexedDB; user docs page `docs/wiki/editor/saving.md`.
- 2026-11-30: chore:[#247] merged `develop` (#341 Vitest setup, #342 app unit tests in the acceptance reports, #343 the TypeScript core); 33 unit and 37 end-to-end app tests pass after the merge.
- 2026-11-30: docs:[#247] opened #346 into `develop`; ticked PG-08.2 (PG-08 In progress, 27 / 262 criteria ticked).
- 2026-11-30: chore:[#247] merged `develop` after #344 (website, WS-03.1 to WS-03.3); kept both CHANGELOG lines and recounted the acceptance status line (30 / 262).
- 2026-11-30: docs:[#247] moved the docs page to `docs/wiki/editor/saving.md` (07-site.md layout) and, as a one-off approved by the adviser, listed it in the sidebar (`editor` in `docs/wiki/meta.json`, new `docs/wiki/editor/meta.json`), so the WS-03.2 sidebar test passes.
- 2026-11-30: docs:[#247] opened the "Using the editor" sidebar folder by default (`defaultOpen` in `docs/wiki/editor/meta.json`), so the site's WS-03.2 sidebar test sees the saving page.
