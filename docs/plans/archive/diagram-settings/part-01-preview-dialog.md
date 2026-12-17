# Part 1: the settings dialog in the design preview

## Goal

A shared `diagram-settings-dialog-view.svelte` in `canvas-ui` with the name, description, line notation, default table color (Auto and the 12 table colors), default column type (the dialect's types with params), table comments collapsed and, in server mode only, autosave with its interval; the design preview's File > Diagram settings opens it on the preview's own state (Apply changes the preview's diagram, one step back with Ctrl/Cmd+Z where the preview has undo); a static e2e test opens it in the preview and finds every field (DM-05.1 preview half). Then the owner reviews it (D1).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-05.
3. `apps/web/src/lib/features/diagrams/diagram-settings-dialog.svelte` (today's real dialog: name, line notation, server autosave; its markup and labels move into the shared view), `apps/web/src/lib/features/canvas-ui/reset-positions-dialog-view.svelte` with `features/design-preview/reset-positions-dialog.svelte` and `features/canvas/diagram-canvas.svelte` (the shared-view pattern: one view, a thin wrapper per canvas).
4. `apps/web/src/lib/features/design-preview/preview-editor.svelte` (`openSettings: () => {}`, the File menu entry `file.settings`), `preview-diagram.svelte.ts` (the preview's state, its undo stack and `historyEvent`), `preview-document.ts` (the preview document's `settings`), `preview-dialects.ts` (`dialectTypes`, the types with params), `features/canvas/table-colors.ts` (`tableColors`) and `features/inspector/inspector-panel.svelte` (how the 12 colors are shown).
5. `apps/web/src/lib/i18n/en.ts` (`diagramSettings`, `tableColors`), `apps/web/tests/e2e/help-about.spec.ts` (a small spec on the preview through `canvas-behavior-pages.ts`).

## Known facts

1. Checked 2026-12-17: the preview's File > Diagram settings does nothing (`openSettings: () => {}`); the real dialog shows only the name, line notation and server autosave. The core and file format already hold `description`, `default_table_color` (`"auto"` or a color), `default_column_type` and `comments_collapsed` (`06-data-model.md`, Settings).
2. The preview is the owner's reference; this part is the one place the plan changes it, as DM-05.1 asks, and the owner then reviews it (D1). Keep the look of the app's other dialogs (shadcn `Dialog`, `Button`, the label and hint styles of the current dialog).

## Code

Files: new `apps/web/src/lib/features/canvas-ui/diagram-settings-dialog-view.svelte`, new `apps/web/src/lib/features/design-preview/diagram-settings-dialog.svelte` (the preview's wrapper), `preview-editor.svelte`, `preview-diagram.svelte.ts` (settings state and one undo step), `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/e2e/diagram-settings.spec.ts`, this README. The real editor's dialog is not touched (part 2).

1. `diagram-settings-dialog-view.svelte` renders props only:
   ```
   type DiagramSettingsValues = { name: string; description: string; relationshipStyle: RelationshipStyle;
     defaultTableColor: "auto" | TableColorName; defaultColumnType: string; areCommentsCollapsed: boolean;
     autosaveSeconds: number | null };
   props: isOpen, onOpenChange, values (as the diagram holds them), columnTypes (the dialect's types with their params, for the picker),
          isOnServer (autosave shown only then), onApply(values), isApplying, problem (string | null)
   ```
   It keeps its own form state from `values` when it opens; Apply is disabled until something changed (and while the name is empty after trimming, which DM-08.3 words later). Fields in this order: Name; Description (a textarea, two to four lines); Line notation (the current radios); Default table color (Auto plus the 12 colors as swatches with names for screen readers, as the inspector shows them); Default column type (a select of the dialect's types and a params input where the type takes params, as the column editor offers them); Table comments collapsed (a switch with a one-line hint); Autosave and its interval (server only, as today). Labels and hints in `messages.diagramSettings`.
2. The preview: `preview-diagram.svelte.ts` keeps `description`, `defaultTableColor`, `defaultColumnType`, `areCommentsCollapsed` with the name and line notation it has, from `preview-document.ts`'s `settings`; `applySettings(values)` records one undo step (as its other edits do) so Ctrl/Cmd+Z restores them all. `design-preview/diagram-settings-dialog.svelte` wraps the view; `preview-editor.svelte`'s `openSettings` opens it (never in server mode for the preview: `isOnServer` false).
3. Behavior beyond showing and storing the values (the next new table taking the color, comments collapsed on open) is parts 3 and 4; in the preview, applying a default does nothing else yet.
4. `tests/e2e/diagram-settings.spec.ts`: `test("DM-05.1 the design preview's Diagram settings shows every field")` on the preview page: File > Diagram settings opens the dialog; it has Name (the diagram's name), Description, Line notation, Default table color with Auto and 12 colors, Default column type, Table comments collapsed, and no Autosave; Apply after a change closes it and Ctrl/Cmd+Z restores the old values (open again to check).
5. Handoff names exactly what the owner should look at: how to start the dev server in this worktree (`cd apps/web && bun run dev`, the port), the page (`/d/online-shop`), and File > Diagram settings, with one line per field on what it does.

## Steps

1. `git pull` on `feat/diagram-settings`; `bun install` if `bun.lock` changed.
2. Follow the Code section; app: the changed package's Vitest and `bun run check`; Rust only if the core changed (fmt, clippy, tests, `cargo clean`). Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the preview's dialog shows every DM-05.1 field, its e2e test passes in CI, every check on the head commit passes, and Handoff names exactly what the owner should look at.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
