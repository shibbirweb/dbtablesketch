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
- The editor is editable only when `!session.isReadOnly && tabLock.isEditingHere && !layout.isPresenting` (`features/shell/diagram-editor.svelte:150`); Save and Make a copy are off while read-only (`features/diagrams/create-diagram-commands.ts:303`, `:313`), the controller refuses saving (`diagram-storage-controller.svelte.ts:416`, `:580`) and drafts (`:296`).
- The tab lock banner (`diagram-editor.svelte:999` to `:1004`, `data-testid="read-only-banner"`, `messages.tabLock`) is the look to copy (D4).
- A file reaches the editor through `openFileInEditor` (`features/diagrams/open-file-command.ts`), the hand-off, then `controller.openFile` (`diagram-editor.svelte:585`, `diagram-storage-controller.svelte.ts:268`). The import dialog refuses a newer file ("open it instead", `core/ts-core/import/json-importer.ts:24` to `:27`).

## Code

- Approach (D4): the core already opens a newer file read-only (`session.isReadOnly`) with its reason as the first warning, and Save, Save as, Make a copy, drafts and autosave already stop while read-only. This part only shows it: a banner above the tab lock banner, and tests.
- Files:
  - `apps/web/src/lib/features/diagrams/newer-file-warning.ts` (new):
    ```ts
    // The warning the editor shows for a file from a newer format_version (PG-09.4, CR-06.3): the
    // core opens such a file read-only, and its first open warning says why.
    import { messages } from "#lib/i18n/en.ts";

    /** The banner text for a read-only file, or null when the diagram is editable. */
    export function newerFileWarning(isReadOnly: boolean, warnings: readonly string[]): string | null {
      if (!isReadOnly) {
        return null;
      }
      return warnings[0] ?? messages.newerFile.fallback;
    }
    ```
    `session.isReadOnly` is set only for a newer file (`core-state.ts:34`); the tab lock and presenting are separate (`diagram-editor.svelte:150`), so they never show this banner.
  - `apps/web/src/lib/features/diagrams/newer-file-warning.test.ts` (new), titles: `PG-09.4 an editable diagram shows no newer file warning`, `PG-09.4 a read-only file shows the core's first warning`, `PG-09.4 a read-only file without warnings shows the fallback text`.
  - `apps/web/src/lib/i18n/en.ts`: after `tabLock` (`:169` to `:174`):
    ```ts
    newerFile: {
      label: "File from a newer version",
      fallback:
        "This diagram was saved by a newer version of DBTableSketch. It is open read-only: update DBTableSketch to edit it.",
    },
    ```
  - `apps/web/src/lib/features/shell/diagram-editor.svelte`: import `newerFileWarning`; `const readOnlyFileWarning = $derived(newerFileWarning(session.isReadOnly, session.warnings));` next to `isEditable` (`:150`); right before the tab lock banner (`{#if !tabLock.isEditingHere && !layout.isPresenting}`, `:999`):
    ```svelte
    {#if readOnlyFileWarning !== null && !layout.isPresenting}
      <aside
        aria-label={messages.newerFile.label}
        class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
        data-testid="newer-file-banner"
      >
        <span>{readOnlyFileWarning}</span>
      </aside>
    {/if}
    ```
  - `apps/web/tests/e2e/open-newer-file.spec.ts` (new). Helper in the file, copying `openFixtureFile` (`tests/e2e/design-parity-pages.ts:447` to `:462`) with the file's text from `packages/file-format/fixtures/newer/blog-version-6.dbts.json` (read like `tests/e2e/diagram-files.ts:9`; diagram id `01a2291d-7571-713d-9fe5-38a9bf9a473e`, name "Blog", MySQL). Call `withoutFileSystemAccess(page)` (`diagram-files.ts`) first, as `openSample` does. Tests:
    - `PG-09.4 a file from a newer format_version opens read-only with a warning`: the URL is `/d/<id>`, `getByRole("complementary", { name: "File from a newer version" })` contains "newer version of DBTableSketch" and "read-only"; the tables show (`[data-table-node="users"]` visible); the File menu's `Save` and `Save as` menu items are disabled (check how `saving-save-as.spec.ts` or `unsaved-changes-and-tabs.spec.ts` asserts a disabled menu item and copy it); the toolbar's Table button (`getByRole("toolbar", { name: "Canvas tools" })`) adds no table: the status bar table count stays the same.
    - `PG-09.4 a read-only file still searches and exports`: `getByRole("searchbox", { name: "Search tables" }).fill("users")` filters the Tables list; File > Export > MySQL (copy `openExportFromMenu` and `downloadText` from `export-dialog.spec.ts:13` to `:26`) downloads SQL containing `CREATE TABLE`.
    - `PG-09.4 a current file opens editable without the warning`: open `fixtures/valid/blog.dbts.json` the same way; the banner has count 0 and File > Save is enabled.
- Pattern to copy: the tab lock banner (`diagram-editor.svelte:999` to `:1004`), `openFixtureFile` and `export-dialog.spec.ts` helpers.
- Left as is (record in Handoff, not fixed here): reloading a newer file's tab finds no saved diagram, since a read-only file is never written to browser storage.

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
