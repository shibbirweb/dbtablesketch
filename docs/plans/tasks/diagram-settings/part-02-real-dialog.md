# Part 2: the real dialog renders the preview's

## Goal

The real editor's Diagram settings renders the same view, filled from the document; Apply writes every changed field (`name`, `description`, `settings`) through the core as one undo step, so one Ctrl/Cmd+Z restores them all; the diagram then has unsaved changes, and after a save and a reload the dialog shows the new values, in static mode and on the server build; autosave stays server only; Apply stays disabled while the name is empty after trimming spaces, with "A diagram needs a name." under the field (D2) (DM-05.1, DM-05.2, the Diagram settings half of DM-08.3).

## Read first

1. This plan's README (Rules, Decisions D1 and D2, Handoff: what part 1 left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`: DM-05.1, DM-05.2, DM-08.3.
3. `apps/web/src/lib/features/canvas-ui/{diagram-settings-dialog-view.svelte, diagram-settings.ts}` (part 1's shared view), `apps/web/src/lib/features/design-preview/diagram-settings-dialog.svelte` (how the preview wraps it), `apps/web/src/lib/features/diagrams/{diagram-settings-dialog.svelte, diagram-storage-controller.svelte.ts (updateSettings, rename, autosaveSeconds)}`, `apps/web/src/lib/state/core-session.svelte.ts` (`#refreshSummary`, `catalog`, `serialize`), `apps/web/src/lib/features/tables-panel/column-type-text.ts` (`parseTypeText`, `typeText`, `defaultParamText`), `apps/web/src/lib/features/canvas/table-colors.ts`, `apps/web/src/lib/features/diagrams/make-diagram-copy.ts` (reads description and settings with `serialize` and `readDiagramFile`), `apps/web/tests/e2e/diagram-settings.spec.ts`, `apps/web/tests/server/diagrams-saving.spec.ts`.

## Known facts

1. Checked 2026-12-17: the core already stores and changes every field: `diagram.update` sets `name` and `description`; `settings.update` sets `default_table_color` (a hex, or `"auto"`), `default_column_type` (a `ColumnType`: `name`, `params`, `array_dims`), `comments_collapsed`, `autosave_seconds` and `relationship_style`. No core or protocol change is needed.
2. `diagram.summary` (what `CoreSession` keeps as state) answers only the name, dialect, `relationship_style` and `autosave_seconds`, not the description or the other settings. `make-diagram-copy.ts` reads them with `session.serialize({ markSaved: false })` and `readDiagramFile`; use the same when the dialog opens (no protocol change for a dialog read).
3. The dialog's colors are palette names (`TableColorName`); the document stores a hex (`tableColors` maps name and hex, `tableColorName(hex)` the other way; a hex outside the palette: see Code 1). Types: `parseTypeText(text, catalog)` turns `varchar(100)` into a `ColumnType`, `typeText(type)` back; `session.catalog(dialect)` lists the dialect's types and `defaultParamText(catalogType)` their default params.
4. `diagram-settings-dialog.svelte` (static and server) today shows only the name, line notation and server autosave, through `controller.updateSettings(name, relationshipStyle, autosaveSeconds)`; it is opened from `diagram-editor.svelte` (`<DiagramSettingsDialog ...>`). Part 1's view checks only `name !== ""` after trimming for Apply and shows no message (D2 adds it).
5. The owner said "continue the feature" on 2026-12-17 when asked to review part 1's preview dialog; the adviser takes that as D1's approval (README D1).

## Code

Files: `apps/web/src/lib/features/diagrams/diagram-settings-dialog.svelte` (now a thin wrapper of the shared view), `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` (read and apply every field), new `apps/web/src/lib/features/diagrams/diagram-settings-values.ts` (+ `.test.ts`) for the mapping, `apps/web/src/lib/features/canvas-ui/diagram-settings-dialog-view.svelte` (the blank name message, D2, both canvases), `apps/web/src/lib/i18n/en.ts` (`diagramNeedsName`, drop `messages.diagramSettings.description` once unused), `apps/web/tests/e2e/diagram-settings.spec.ts`, new `apps/web/tests/server/diagram-settings.spec.ts`, this README.

1. `diagram-settings-values.ts` (pure, Vitest):
   - `settingsValuesOf(diagram: { name, description, settings }, columnTypeTextOf): DiagramSettingsValues`: `defaultTableColor` = `"auto"` for `"auto"`, else `tableColorName(hex)`; a hex outside the palette also reads `"auto"` in the form but is never written back unless the user picks a color (keep the stored hex: `areSettingsValuesEqual` compares against what was read, and Apply sends only changed fields).
   - `settingsChangesOf(before, after, parseType): { name?, description?, settings: SettingsChanges }` with only the changed fields: the name trimmed; the color as `"auto"` or the palette hex; the type through `parseTypeText` (a text the catalog cannot read is kept as a custom type, as the type picker does); `comments_collapsed`; `autosave_seconds` only on the server.
2. Controller: `async readSettingsValues(): Promise<DiagramSettingsValues>` (serialize without marking saved, `readDiagramFile`, `settingsValuesOf`; `typeText` for the type) and `async applySettings(before, after)`: one `session.apply(messages.diagramSettings.settingsLabel, [diagram.update?, settings.update?])` with only what changed, then `followAutosaveSetting()`; nothing sent when nothing changed. Replace `updateSettings` with it (update its callers and tests); `rename` stays.
3. `diagram-settings-dialog.svelte`: on open, `values = await controller.readSettingsValues()` and `columnTypes` from `session.catalog(dialect)` mapped to `{ name, defaultParams: defaultParamText(type) || undefined }` (load both before showing the form; the view takes them as props); render `DiagramSettingsDialogView` with `isOnServer`, `onApply` calling `controller.applySettings(values, chosen)` then closing, `isApplying`, and `problem` from a failed apply (the error's message). The look is the preview's (same view), so nothing else to style.
4. The shared view (D2, both canvases): while the name is empty after trimming, Apply stays disabled and `p[data-name-problem]` "A diagram needs a name." shows under the Name field (`aria-invalid`, `aria-describedby`), as the dashboard's Edit dialog does.
5. Tests:
   - `tests/e2e/diagram-settings.spec.ts` (static build): `DM-05.1 the real editor's dialog shows the same fields as the preview` (open a saved diagram, File > Diagram settings: Name, Description, Line notation, Default table color, Default column type, Table comments collapsed; no autosave; the same labels as the preview test); `DM-05.2 Apply writes every field as one undo step, unsaved until saved, and back after a reload` (change the name, description, notation, color, type `varchar(100)`, comments collapsed; Apply: the title shows the new name, the save status reads unsaved; one Ctrl/Cmd+Z: reopening the dialog shows every old value; Ctrl/Cmd+Shift+Z, Save, reload: the dialog shows every new value); `DM-08.3 a blank name keeps Apply disabled with a message` on both pages (the real editor and `/d/online-shop`).
   - `tests/server/diagram-settings.spec.ts` (server build): `DM-05.1 on the server the dialog also shows autosave` and `DM-05.2 Apply on the server is one undo step and holds after a save and a reload` (the same steps; with autosave on, wait for "Saved" instead of pressing Save).

## Steps

1. `git pull` on `feat/diagram-settings`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-05.1 and DM-05.2 Playwright tests pass in CI on both builds and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
