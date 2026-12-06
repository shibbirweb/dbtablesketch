# Part 2: File menu on the preview

## Goal

The preview's File menu gets this plan's items as the design (D3, D7): Open becomes a submenu with This device... (Mod+O) and Browser..., a dialog listing the diagrams saved in this browser; with unsaved changes, opening asks This window (Save, Don't save or Cancel first) or New window; a linked diagram shows its file name at the top of the File menu and offers Unlink file; an Autosave item with a check mark. All simulated with part 1's `PreviewSaving`. The real editor's menu stays as it is (parts 6, 9 and 10 bring these items there).

## Read first

- `README.md` (D3, D7) and Handoff from part 1.
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 37 to 42 (PG-09.5 to PG-09.10) and 55 to 64 (PG-17).
- `apps/web/src/lib/features/shell/menu-bar.svelte` (whole, about 230 lines).
- The files part 1's Handoff names.

## Known facts

- The menu bar builds File, Edit, View and Help from `menuCommandIds` (`menu-bar.svelte:38`) and already has one submenu, Export (`menu-bar.svelte:87` to `:117` in the item loop), and a Theme submenu with radio items. Checked 2026-12-06 on `acba9b1`.
- The diagram list's cards show name, dialect, tables and saved time (`features/diagrams/saved-diagram-card.svelte`); `describeSavedTime` is in `features/diagrams/saved-time.ts:8`.
- The leave dialog (Save, Don't save, Cancel) is `features/diagrams/leave-without-saving-dialog.svelte` (PG-08.7).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section: menu item kinds, command ids, the saved diagrams dialog, the open-window question, the preview wiring and messages, with unit tests; run the touched folders' vitest.
3. `saving-file-menu-preview.spec.ts` with the Code section's tests; `bun run check`.
4. Commit (`feat:[#248] the File menu's open choices, linked file name, Unlink file and Autosave on the design preview`) with Status and Handoff, push, wait for CI.

## Done when

- On `/d/online-shop` every item in the Goal works as simulated, the e2e tests pass in CI and every other check passes; the real editor's menu is unchanged.
- Handoff lists each new item and dialog and how to reach it on `/d/online-shop`.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
