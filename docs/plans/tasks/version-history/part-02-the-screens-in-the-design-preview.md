# Part 2: The screens in the design preview

## Goal

Every screen of version history but the version's page works in the design preview, from components the real editor can render.

## Read first

1. This plan's README and part 1's Handoff.
2. VH-01.1, VH-02.1, VH-02.3, VH-02.4 and VH-04.1 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `version-storage.ts` has `VersionSummary`, `versionProblems` and the two length limits.
- The design preview has no core: its document is `preview-diagram.svelte.ts` with an undo history of its own, and its saving is `preview-saving.svelte.ts`, which saves nothing.
- Dialogs both pages share are in `apps/web/src/lib/features/canvas-ui/` and `features/diagrams/` (`rename-diagram-dialog.svelte`, `delete-diagram-dialog.svelte` are the nearest patterns); times are worded in `saved-time.ts`.
- Part 1 mounts `history-panel.svelte` only while the History tab is open and gives it no props, on both pages, through `loadHistoryPanel()`. The versions and the open dialog live outside it. Until part 3 the real editor passes nothing, and its panel shows only "No versions yet.", without a button that does nothing.
- The first load is at 207,381 of 210,000 bytes: the dialogs, the list and their words are loaded with the panel.
- The preview is the owner's reference: this part adds to it and changes nothing that is there.

## Code

Files: `apps/web/src/lib/features/version-history/` (`history-panel.svelte`, `version-row.svelte`, `tag-version-dialog.svelte`, `delete-version-dialog.svelte`, `restore-version-dialog.svelte`, `version-list-keys.ts`), `design-preview/preview-versions.svelte.ts`, `preview-editor.svelte`, `command-registry.ts`, `menu-bar.svelte`, `en.ts` or a messages file loaded with the panel.

1. **The components take data and callbacks**, no storage: `versions`, `isLoading`, `problem`, `canTag`, `onTag`, `onOpenPreview`, `onRestore`, `onDelete`.
2. **Tag a version** (VH-01.1): Name (required, 1 to 100 characters after trimming) and Note (at most 2000), counted as `versionProblems` counts; Tag disabled while the name is empty, with the reason shown for a name or note too long; Cancel and Escape tag nothing. While tagging, Tag is busy and cannot be pressed twice.
3. **The list** (VH-02.1): newest first, name, note below it, date and time in the user's locale, the author when there is one; "No versions yet." with Tag a version, and the same button above a list. A long name or note wraps inside the panel.
4. **A version's menu** (VH-02.3): Open preview, Restore, Delete version, which asks first. No Compare with current (D3).
5. **Keyboard** (VH-02.4): one Tab stop, Up and Down (Home, End) between versions, Enter opens the preview, Shift+F10 and the menu key the menu; the row's name is "<name>, tagged <date>". After a deletion the focus goes to the next version, or to Tag a version.
6. **Restore's question** (VH-04.1): "Restore <name>? The diagram is replaced by this version.", "Tag the current diagram first" checked, Restore and Cancel.
7. **In the design preview**: `preview-versions.svelte.ts` keeps versions in memory, starting with two so there is something to look at; Tag copies the preview's document, Restore puts one back as one undo step "Restore version", Delete removes one. File > Tag a version and the palette's open the dialog; the real editor does not register the command yet.
8. **Tests**: Vitest component tests titled VH-01.1, VH-02.1 and VH-02.4; `version-history-preview.spec.ts` for the preview's flow; the dialogs and the panel in `axe-every-screen.spec.ts` in both themes.

## Steps

1. `git pull` on `feat/version-history`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every screen the Code section names is in the design preview and passes axe in both themes.
- The components know nothing of the preview or of storage.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; nothing that was in the design preview changed.
- Tick this part in README Status and rewrite README Handoff.
