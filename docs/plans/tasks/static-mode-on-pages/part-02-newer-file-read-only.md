# Part 2: Newer file read-only

## Goal

A `.dbts.json` file from a newer `format_version`, opened with File > Open, dropped on the start page or opened from the list's Open button, opens in the editor read-only with a warning banner that gives the core's reason; editing, saving and autosave stay off, while viewing, search and export work (PG-09.4, D4).

## Read first

- `README.md` (rules, D4) and Handoff from part 1.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 36 (PG-09.4) and `docs/plans/acceptance/07-platform.md` line 38 (CR-06.3).
- The files the Code section names.

## Known facts

- Checked 2026-12-06 on `7867c66`: the file format reads a newer file as `readOnly: true` with the warning "The diagram was saved by a newer version of DBTableSketch (file format version N; this app reads up to version M). It is open read-only: update DBTableSketch to edit it." (`packages/file-format/src/read.ts:111` to `:114`); a newer file whose known parts changed shape is refused as `unreadable_newer_version` (`:103`). Fixtures: `packages/file-format/fixtures/newer/blog-version-6.dbts.json` and `tables-as-map-version-6.dbts.json` (the second is refused).
- The core's `session.open` replies `read_only` and `warnings` (`apps/web/src/lib/core/ts-core/requests/session-requests.ts:124` to `:125`); `CoreSession` keeps `isReadOnly` and `warnings` (`apps/web/src/lib/state/core-session.svelte.ts:401` to `:405`). No UI shows `session.warnings` today.
- The editor is editable only when `!session.isReadOnly && tabLock.isEditingHere && !layout.isPresenting` (`features/shell/diagram-editor.svelte:149`); Save and Make a copy are off while read-only (`features/diagrams/create-diagram-commands.ts:303`, `:313`), the controller refuses saving (`diagram-storage-controller.svelte.ts:416`, `:580`) and drafts (`:296`).
- The tab lock banner (`diagram-editor.svelte:996` to `:1004`, `data-testid="read-only-banner"`, `messages.tabLock`) is the look to copy (D4).
- A file reaches the editor through `openFileInEditor` (`features/diagrams/open-file-command.ts`), the hand-off, then `controller.openFile` (`diagram-editor.svelte:582`, `diagram-storage-controller.svelte.ts:268`). The import dialog refuses a newer file ("open it instead", `core/ts-core/import/json-importer.ts:24` to `:27`).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/static-mode-on-pages`.
2. Follow the Code section, with unit tests.
3. The e2e spec the Code section names; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#248] open files from a newer version read-only with a warning`) with Status and Handoff, push, wait for CI and fix what this part broke.

## Done when

- PG-09.4 has passing unit and e2e tests in CI; every other check passes.

## Review before ending

- The banner never shows for an older or current file, and the tab lock banner still works.
- Tick this part in README Status and rewrite README Handoff.
