# Part 3: Tag and list versions

## Goal

The real editor tags, lists and deletes versions on both builds.

## Read first

1. This plan's README and part 2's Handoff.
2. VH-01 and VH-02 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The Handoff of `docs/plans/archive/version-storage/README.md`.
4. The files the Code section names.

## Known facts

- `BrowserVersions` needs the connection `createBrowserAppStorage` shares, which `AppStorage` does not expose yet; `ServerVersions` needs the app's `ServerStorage` for `revisionOf`.
- `list` of a diagram never saved is `not_found` in both adapters: the panel shows that as no versions.
- `DiagramStorageController.save()` answers `never_saved`, `file_changed`, `read_only` or a storage problem; with a revision conflict waiting it shows its question. `diagramCommands.save` opens Save as for a diagram never saved.

## Code

Files: `apps/web/src/lib/storage/storage-context.ts`, `features/version-history/version-history-state.svelte.ts` (new), `create-diagram-commands.ts` or the controller for the save before tagging, `diagram-editor.svelte`, `editor-commands.ts`, `app-prefetch.ts`.

1. **`AppStorage.versions(): Promise<VersionStorage>`** loads the adapter of the build with `import()` once and keeps it.
2. **`VersionHistoryState`**: `load`, `tag`, `remove`, the list, a problem in words and whether it is loading. An answer that comes after the editor closed or after a newer request is dropped.
3. **Tagging** (VH-01.2): saves first when there is anything unsaved, waiting for a save that runs; a static diagram never saved opens Save as and tags once that saved; when the save did not succeed (cancelled, a file changed, full storage, a conflict) nothing is tagged and the dialog keeps the name and note. Server mode's 409 on tagging goes through the same conflict question as a save.
4. **While the tab is read-only** (another tab edits, a file from a newer app): the list and Open preview work, Tag, Restore and Delete are disabled with the reason.
5. Restore stays out of the real editor's menu until part 6, and Open preview until part 5: the components take the missing callbacks as "not shown".
6. **Tests**: `version-tagging.spec.ts` on both builds for VH-01.1, VH-01.2 (edit, tag, find the edit in the version's document), VH-02.1, VH-02.3's deletion; VH-01.4 a reload, deleting the diagram, and the files of Save as and Download without versions; Vitest for the state's failures and late answers.

## Steps

1. `git pull` on `feat/version-history`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The criteria the Code section names have tests, on both builds where they say so.
- A failed save never leaves a version behind.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the version classes are not in the first load.
- Tick this part in README Status and rewrite README Handoff.
