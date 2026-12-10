# Part 2: Setting, summary and popover

## Goal

View > Memory and performance as a checked item remembered with the layout (D3), the status bar summary (core memory and frame rate) through a new optional snippet only the real editor passes, and the popover with every metric, "not available in this browser" where a number is null (PF-02.1, PF-02.2 in the UI). The warning is part 3.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 1; `docs/plans/04-decisions.md` D12; `docs/plans/11-ui-architecture.md` around line 135 (status bar).
- The files the Code section names, by line range.

## Known facts

- Checked 2026-12-10 on `be8318a`: the View menu's items are listed in `apps/web/src/lib/features/shell/menu-bar.svelte:87` to `:104` (`menuCommandIds.view`); an id with no registered command is left out of the menu, so the design preview (which registers its own commands) shows no new item. A checked item is a command with `isChecked` (`apps/web/src/lib/commands/editor-commands.ts:192` to `:196`, `file.autosave`); the menu renders it as a checkbox item (`menu-bar.svelte:272` to `:276`).
- `LayoutState` remembers its fields in `localStorage` under `dbtablesketch.editor-layout` (`apps/web/src/lib/state/layout-state.svelte.ts`: the `RememberedLayout` type at `:21` to `:36`, read in the constructor at `:120` to `:135`, written by `rememberLayout()`; toggles such as `toggleNoteToolbar()` at `:174` call it).
- The status bar is `apps/web/src/lib/features/shell/editor-status-bar.svelte` (58 lines; props, then a `<footer data-testid="status-bar">` with the dialect, counts, the preview badge and the warnings button at `ml-auto`). The real editor renders it at `apps/web/src/lib/features/shell/diagram-editor.svelte:1050` to `:1070`; the design preview at `apps/web/src/lib/features/design-preview/preview-editor.svelte:878`.
- `packages/ui` has no popover component yet (only button, dialog, dropdown-menu, sonner, tooltip); `bits-ui` 2.21.0 is installed and `packages/ui/components.json` exists, so `bunx shadcn-svelte@1.8.1 add popover` run in `packages/ui` generates one (W8 did the same for the first five).
- From part 1 (Handoff): `MemoryMonitor` and `MemorySnapshot` in `apps/web/src/lib/state/memory-monitor.svelte.ts`, `provideMemoryMonitor`; `stats` throws before a document is open and the monitor keeps its last numbers, so starting it early is safe; create the monitor only in the browser (the editor component is fine).
- Messages live in `apps/web/src/lib/i18n/en.ts` (status bar messages at `:421` to `:424`).

## Code

- Files:
  - `apps/web/src/lib/state/layout-state.svelte.ts`: `isMemoryPanelShown = $state(false)` with a doc comment (PF-02.1, D3), in `RememberedLayout`, read in the constructor (`?? false`), written by `rememberLayout()`, and `toggleMemoryPanel()` like `toggleNoteToolbar()`.
  - `apps/web/src/lib/commands/editor-commands.ts`: a `view.memoryPanel` command, `label: labels.memoryPanel`, `isChecked: () => layout.isMemoryPanelShown`, `run: () => layout.toggleMemoryPanel()`; add `"view.memoryPanel"` to the `CommandId` list wherever command ids are typed. `menu-bar.svelte`: `"view.memoryPanel"` after `"view.fullscreen"` in `menuCommandIds.view`.
  - `packages/ui`: `bunx shadcn-svelte@1.8.1 add popover` (pin any new dependency exactly, as W8 did; check `bun scripts/ci/licenses.ts`).
  - `apps/web/src/lib/features/shell/memory-summary.svelte` (new): props `{ snapshot: MemorySnapshot; isWarning?: boolean }` (part 3 sets `isWarning`). A Popover whose trigger is a status bar button `data-testid="memory-summary"` showing `messages.memory.summary(core, fps)` (for example `Core 24 MB, 60 fps`; `Core n/a` when null); the content `data-testid="memory-details"` is a two-column list (`<dl>`), one row per metric: core memory, JS heap (used of limit), device memory, storage (used of quota), frame rate, tables, columns, relationships, rendered objects. A null value shows `messages.memory.notAvailable` ("not available in this browser").
  - `apps/web/src/lib/features/shell/memory-format.ts` (new): `formatBytes(bytes: number): string` (KB, MB, GB with one decimal under 10, binary units, `1.5 GB`), used by the summary. Its test file `memory-format.test.ts`: `PF-02.2 sizes read in KB, MB and GB`.
  - `editor-status-bar.svelte`: a new optional snippet prop `memorySummary?: Snippet`, rendered right before the warnings button (the button keeps `ml-auto`, so put the summary inside a wrapper that also sits at the right, or move `ml-auto` to a wrapper holding both). Nothing else changes, so the preview's bar is unchanged.
  - `diagram-editor.svelte`: create `const memoryMonitor = provideMemoryMonitor(new MemoryMonitor(() => session.readStats(), () => renderCache.objects.size))`; an `$effect` starts it when `layout.isMemoryPanelShown` and a document is open, and stops it otherwise and on destroy; pass the `memorySummary` snippet rendering `<MemorySummary snapshot={memoryMonitor.snapshot} />` only when `layout.isMemoryPanelShown`.
  - `en.ts`: `memoryPanel: "Memory and performance"` in the menu labels; a `memory` group with `summary`, `notAvailable`, the row labels and `usedOf(used, limit)`.
- Names: `isMemoryPanelShown`, `toggleMemoryPanel`, `view.memoryPanel`, `MemorySummary`, `formatBytes`, test ids `memory-summary` and `memory-details`.
- Pattern to copy: the checked command `editor-commands.ts:192`; a remembered toggle `layout-state.svelte.ts:174`; the status bar's existing spans for type sizes and colors.
- Local checks: `cd apps/web && bunx --bun vitest run src/lib/features/shell src/lib/state --reporter=dot`, `bun run check`.

## Steps

1. `git pull` on `feat/memory-panel`.
2. Follow the Code section (clean stop point: commit after the setting and the command work, before the popover).
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#257] ...` or `test:[#257] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
