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

1. PR 1 (#346): green at 38323c1, waiting for the adviser to merge.
2. PR 2 (committed locally, pushed once #346 merges): CoreSession (`apps/web/src/lib/state/`), the storage controller, Open (list button, File > Open, drop), Save, Save to file (File System Access write-back or download), the editor loading the real document (title, saved state, counts; the canvas and panels stay on the design preview's sample until the real canvas replaces them). Ticks PG-08.1, PG-08.5, PG-09.2 and PG-09.3 with its pull request number. Waiting on the adviser for two shared-file edits: `"#lib/core"` in `apps/web/package.json` imports, and the website's WS-01.3 deep-link tests.
3. Switch the list summary from reading the serialized bytes (`describeDiagramFile`) to the core's `diagram.summary` once #349 is in `develop`.
4. PR 3: recovery drafts in the editor with `serialize { mark_saved: false }` (PG-08.3), the unsaved-changes prompt (PG-08.4), the tab lock (PG-08.6), Make a copy (DM-04), New diagram.
5. PR 4: PG-10 deep links, offline after load, Help > About.
6. PR 5: PG-09.4 end to end; PG-09.1 for `.sql` once SQL import exists.

## Update log

- 2026-11-30: feat:[#247] StorageAdapter port, BrowserStorage over IndexedDB (summaries and documents in one transaction, rename keeps every field, delete also drops the recovery draft), recovery drafts store and debounced DraftWriter, `full` and `blocked` storage errors, the diagram list reading browser storage (newest first, dialect, table count, saved time, rename, delete with confirmation, a message when storage is blocked) next to the sample diagram; Vitest tests with fake-indexeddb, Playwright tests seeding IndexedDB; user docs page `docs/wiki/editor/saving.md`.
- 2026-11-30: chore:[#247] merged `develop` (#341 Vitest setup, #342 app unit tests in the acceptance reports, #343 the TypeScript core); 33 unit and 37 end-to-end app tests pass after the merge.
- 2026-11-30: docs:[#247] opened #346 into `develop`; ticked PG-08.2 (PG-08 In progress, 27 / 262 criteria ticked).
- 2026-11-30: chore:[#247] merged `develop` after #344 (website, WS-03.1 to WS-03.3); kept both CHANGELOG lines and recounted the acceptance status line (30 / 262).
- 2026-11-30: docs:[#247] moved the docs page to `docs/wiki/editor/saving.md` (07-site.md layout) and, as a one-off approved by the adviser, listed it in the sidebar (`editor` in `docs/wiki/meta.json`, new `docs/wiki/editor/meta.json`), so the WS-03.2 sidebar test passes.
- 2026-11-30: docs:[#247] opened the "Using the editor" sidebar folder by default (`defaultOpen` in `docs/wiki/editor/meta.json`), so the site's WS-03.2 sidebar test sees the saving page.
- 2026-11-30: feat:[#248] CoreSession (rune state class on CoreClient: capabilities, document id, read-only, warnings, revision, dirty, history, issues, counts), DiagramStorageController (open from browser or file, Save, Save to file, unsaved changes kept when a write fails), FileStorage (File System Access open and write-back, save picker, input and download fallbacks, dropped files with handles), File > Open, Save and Save to file with shortcuts, the list's Open file button and drop to open, the editor loading the real document with loading, not-found and failed states; Svelte plugin in `apps/web/vitest.config.ts` (adviser approved); 11-ui-architecture.md State table updated; docs page and CHANGELOG updated. Not pushed yet.
