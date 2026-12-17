# Part 2: the Optimized view switch and the design preview

## Goal

A view preference remembered in this browser, Optimized view, off by default; the Preferences dialog gets a View section with its switch on both canvases, and the server build shows Preferences with only that section (D2); the design preview follows the switch (with it off the preview stays as it is; with it on, levels of detail as PF-01.2 describes). Then the owner looks at the preview (D1) before part 3 (CV-25.1, the preview half of CV-25.2 and CV-25.3).

## Read first

1. This plan's README (Rules, D1 to D3, Handoff: what part 1 left).
2. `docs/plans/acceptance/01-canvas-editor.md` CV-25 and CV-22; `07-platform.md` PF-01.2.
3. `apps/web/src/lib/features/diagrams/preferences-dialog.svelte` and `saving-preferences.svelte.ts` (`SavingPreferences`, `PreferencesStorage`, `browserStorage`, `readStoredPreferences`: the pattern for a remembered preference and its tests in `saving-preferences.svelte.test.ts`).
4. `apps/web/src/lib/commands/editor-commands.ts` (`staticModeOnlyCommandIds` and `file.preferences`, lines ~80 to 95 and ~255) and `editor-commands.test.ts` (the two tests on server and static commands).
5. `apps/web/src/lib/features/shell/diagram-editor.svelte` (`isPreferencesOpen` at ~331, `openPreferences` at ~461, `<PreferencesDialog` at ~1474) and `apps/web/src/lib/features/design-preview/preview-editor.svelte` (~163, ~236, ~417, ~997).
6. `apps/web/src/lib/features/design-preview/editor-preview-state.svelte.ts` (`columnDisplay`, zoom) and how the preview's canvas draws a table by `columnDisplay` (CV-22: all, keys, names).

## Known facts

1. Preferences today holds only static mode's saving choices; server mode does not register `file.preferences` (`staticModeOnlyCommandIds`), so the server build has no way to open it.
2. The design preview never switches levels by zoom: it draws what `columnDisplay` (CV-22, the canvas `...` menu) says at every zoom. With Optimized view off it stays exactly so (D1).
3. The real canvas's levels: full from 50%, keys from 25%, names below (`canvas-geometry.ts` `detailForZoom`), and rectangles below 15% with 500 or more tables in view (`isRectanglesDrawing`); the preview has no rectangles (PF-01.6: its samples never switch). Part 3 makes the real canvas follow the switch; this part does not change the real canvas's drawing.

## Code

Files: new `apps/web/src/lib/features/diagrams/view-preferences.svelte.ts` and its test, `preferences-dialog.svelte`, `apps/web/src/lib/commands/editor-commands.ts` and its test, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/features/design-preview/preview-editor.svelte`, `editor-preview-state.svelte.ts` (or the preview canvas file that picks the table drawing), `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/e2e/canvas-optimized-view.spec.ts`, a server spec `apps/web/tests/server/preferences-view.spec.ts`, this README.

1. `ViewPreferences` (rune state class, like `SavingPreferences`): `isOptimizedViewOn = $state(false)`, read from and written to this browser's storage under its own key at once on change (`setOptimizedView(isOn)`); a storage failure keeps the default. Vitest: off by default, remembered across instances, a broken stored value reads as off (`test("CV-25.1 ...")`).
2. Preferences dialog: a View section (heading "View") with a switch "Optimized view" and one line of help ("Hides table rows when zoomed out, so very large diagrams stay fast."), bound to `ViewPreferences`. The dialog takes an `isSavingShown` (or similar) prop: static mode shows the saving sections and View; server mode shows only View (D2). Labels in `messages.preferences`.
3. Commands: `file.preferences` registered in both modes (remove it from `staticModeOnlyCommandIds`; update the comment and the two command tests: server mode now registers Preferences). The server editor opens the dialog with only View.
4. Design preview: create one `ViewPreferences` in `preview-editor.svelte` and pass it to the dialog; with Optimized view on, the preview draws each table at the lower of its `columnDisplay` and the zoom's level (full from 50%, keys from 25%, names below, the real canvas's cut-offs, imported from `canvas-geometry.ts` rather than copied); with it off, exactly as today. No rectangles on the preview.
5. Tests:
   - `canvas-optimized-view.spec.ts`: `CV-25.1 Preferences has a View section with Optimized view, off by default and remembered` on both canvases (open File > Preferences, the switch is off, turn it on, reload, still on); `CV-25.2 with Optimized view off the preview keeps every row at every zoom` (preview: zoom to 20%, rows still drawn); `CV-25.3 with Optimized view on the preview hides rows when zoomed out, at once` (preview: turn on, zoom 40% shows keys only, 20% names only, without a reload).
   - `tests/server/preferences-view.spec.ts`: `CV-25.1 the server editor's Preferences shows only the View section` (File > Preferences opens; no save place choices; the switch works and is remembered).
6. Stop at the gate (D1): when CI on the head commit passes, tick this part and end; the adviser shows the owner the preview before part 3.

## Steps


1. `git pull` on `feat/canvas-lines-and-detail`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the CV-25.1 tests pass in CI on both canvases and in the server build and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
