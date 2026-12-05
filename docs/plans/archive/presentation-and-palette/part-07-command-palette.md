# Part 7: Command palette

## Goal

Ctrl/Cmd+K on the real editor opens the preview's command palette, now a shared component: one search over actions (the preview's view actions first, then every available menu command) and tables; Up, Down and Enter run the action or go to the table (opened in the Tables list and centered on the canvas); Escape closes (NV-03.1, actions and tables). Columns in the search come in part 7b; this part passes an empty column finder.

## Read first

- `README.md`, and Handoff from part 6.
- `design-preview/command-palette.svelte` (261 lines, the whole file: it moves).
- Only the line ranges named in Code below for the other files.

## Known facts

- Checked 2026-12-05 at `f08a533`.
- The preview palette (`design-preview/command-palette.svelte`) reads `useEditorPreviewState()` and `usePreviewDiagram()`, builds `previewActions` (`:36` to `:118`: present, focus, columns all, keys, names, labels none, kind, name, zoom to selection, reset positions, collapse all, expand all), then menu actions from `commands`, tables and columns (`:120` to `:157`), shows 8 actions and 6 tables with an empty search, 10 of each and 10 columns while searching, and runs entries through a `Dialog` (`:190` to `:261`). It is rendered at `preview-editor.svelte:618` as `<CommandPalette commands={previewCommands} />`, opened at `:390` to `:394` (Ctrl/Cmd+K, checked after `isInMenuOrDialog` and before the typing check, so it works while typing).
- Real editor `shell/diagram-editor.svelte`: `const commands = provideCommandRegistry(new CommandRegistry())` and `commands.register(...createEditorCommands({...}))` at `:221` to `:222`; `const index` (a `DiagramIndex`, `index.tables` is every table's `IndexEntry` with `id`, `name`, `column_count`); `locateTable(tableId)` `:483`; the canvas state's `revealTableInList(tableId)` `:158` to `:162` (selects, opens the Tables tab, `expandedTables.reveal`); `let isShortcutsSheetOpen = $state(false)` `:199` (the pattern for local dialog state); `<ShortcutsSheet ...>` `:706` to `:709`; `handleShortcut` (part 3 put the presenting branch first).
- Registry ids (`commands/editor-commands.ts`): `view.present`, `view.focusMode` (label switches, shortcut `F`), `view.zoomToSelection` (`Shift+2`), `view.collapseAllTables`, `view.expandAllTables`. Their labels for collapse and expand differ from the preview's: the palette shows the preview's (`messages.collapseAllCanvasTables` "Collapse every table", `messages.expandAllCanvasTables` "Expand every table").
- `LayoutState`: `setColumnDisplay("all" | "keys" | "names")`, `setLineLabels("none" | "kind" | "name")`, `isResetPositionsDialogOpen`.
- `messages.columnCount(count)` gives "N cols".

## Code

### 1. `apps/web/src/lib/features/canvas-ui/command-palette-entries.ts` (new)

```ts
// What the command palette (NV-03) shows, given by each editor: actions in order, tables, and a
// column finder for the search.
import type { EditorCommand } from "#lib/commands/command-registry.ts";

export type PaletteAction = { key: string; label: string; shortcut?: string; run: () => void };
export type PaletteTable = { id: string; name: string; columnCount: number };
export type PaletteColumn = {
  id: string;
  tableId: string;
  tableName: string;
  name: string;
  type: string;
};
/** Finds columns for a search; may answer later (the real editor asks the core). */
export type PaletteColumnFinder = (search: string) => PaletteColumn[] | Promise<PaletteColumn[]>;

/** The menu commands that can run now, as palette actions, leaving out `skippedIds`. */
export function commandActions(
  commands: EditorCommand[],
  skippedIds: ReadonlySet<string> = new Set(),
): PaletteAction[] {
  return commands
    .filter((command) => command.run && !skippedIds.has(command.id))
    .filter((command) => command.isAvailable?.() ?? true)
    .map((command) => ({
      key: `command:${command.id}`,
      label: command.label,
      shortcut: command.shortcut,
      run: () => command.run?.(),
    }));
}
```

Add `command-palette-entries.test.ts` (vitest): `commandActions` keeps commands with `run`, drops unavailable ones and `skippedIds`, keeps order, maps label and shortcut.

### 2. `apps/web/src/lib/features/canvas-ui/command-palette.svelte` (new, moved)

`git mv design-preview/command-palette.svelte canvas-ui/command-palette.svelte`, then change only its script so it takes props instead of reading the preview:

```ts
type Props = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  actions: PaletteAction[];
  tables: PaletteTable[];
  findColumns: PaletteColumnFinder;
  onGoToTable: (tableId: string) => void;
  onGoToColumn: (tableId: string, columnId: string) => void;
};
```

- Delete `previewActions`, the two `use...` calls and their imports. `PaletteEntry.group` stays.
- `entries`: actions from `actions` (group "actions"); tables from `tables` with `detail: messages.columnCount(table.columnCount)` and `run: () => onGoToTable(table.id)`; columns from a `columnMatches = $state<PaletteColumn[]>([])` with label `${column.tableName}.${column.name}`, `detail: column.type`, `run: () => onGoToColumn(column.tableId, column.id)`. Same limits and filtering as now (actions 8 or 10, tables 6 or 10, columns 10 only while searching, `label.toLowerCase().includes(search)`).
- Column search, an effect with a guard against late answers:

```ts
let columnSearchSequence = 0;
$effect(() => {
  const search = query.trim().toLowerCase();
  const sequence = ++columnSearchSequence;
  if (search === "") {
    columnMatches = [];
    return;
  }
  void Promise.resolve(findColumns(search)).then((found) => {
    if (sequence === columnSearchSequence) {
      columnMatches = found;
    }
  });
});
```

- `editor.isCommandPaletteOpen` becomes `isOpen` (the open effect and `Dialog.Root open={isOpen} onOpenChange={onOpenChange}`); `runEntry` calls `onOpenChange(false)` then `entry.run()`. Markup unchanged.

### 3. `apps/web/src/lib/features/design-preview/command-palette.svelte` (new, the preview's wrapper)

Keeps the preview's behavior exactly; builds what the shared palette needs:

```svelte
<script lang="ts">
  // The preview's command palette (feature 26): its own view actions first, then the menus'
  // commands, its tables and columns, given to the shared palette.
  import type { EditorCommand } from "#lib/commands/command-registry.ts";
  import CommandPalette from "#lib/features/canvas-ui/command-palette.svelte";
  import {
    commandActions,
    type PaletteAction,
    type PaletteColumn,
  } from "#lib/features/canvas-ui/command-palette-entries.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";

  type Props = { commands: EditorCommand[] };
  let { commands }: Props = $props();
  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  const actions = $derived<PaletteAction[]>([
    // the old previewActions list, unchanged, without the `group` field
    ...commandActions(commands),
  ]);
  const tables = $derived(
    diagram.tables.map((table) => ({ id: table.id, name: table.name, columnCount: table.columns.length })),
  );
  function findColumns(search: string): PaletteColumn[] {
    return diagram.tables
      .flatMap((table) =>
        table.columns.map((column) => ({
          id: column.id,
          tableId: table.id,
          tableName: table.name,
          name: column.name,
          type: column.type,
        })),
      )
      .filter((column) => `${column.tableName}.${column.name}`.toLowerCase().includes(search));
  }
</script>

<CommandPalette
  isOpen={editor.isCommandPaletteOpen}
  onOpenChange={(isOpen) => (editor.isCommandPaletteOpen = isOpen)}
  {actions}
  {tables}
  {findColumns}
  onGoToTable={(tableId) => editor.locateTable(tableId)}
  onGoToColumn={(tableId, columnId) => {
    editor.locateTable(tableId);
    editor.editColumn(tableId, columnId);
  }}
/>
```

(`preview-editor.svelte` keeps `import CommandPalette from "./command-palette.svelte"`; nothing there changes.)

### 4. `apps/web/src/lib/features/shell/diagram-editor.svelte`

- Imports: the shared `CommandPalette` from `#lib/features/canvas-ui/command-palette.svelte`; `commandActions`, `type PaletteAction`, `type PaletteColumnFinder` from `#lib/features/canvas-ui/command-palette-entries.ts`.
- Keep the command list: `const editorCommandList = createEditorCommands({...});` then `commands.register(...editorCommandList);` (same arguments as now).
- State next to `isShortcutsSheetOpen`: `let isCommandPaletteOpen = $state(false);`
- The palette's actions, in the preview's order:

```ts
const paletteLabels = messages.commandPalette.actions;
/** Registry commands the palette lists in its own place, with the preview's labels. */
const paletteLeadCommandIds = new Set([
  "view.present",
  "view.focusMode",
  "view.zoomToSelection",
  "view.collapseAllTables",
  "view.expandAllTables",
]);
function commandAction(commandId: string, label?: string): PaletteAction[] {
  const command = commands.find(commandId);
  if (!command?.run || !(command.isAvailable?.() ?? true)) {
    return [];
  }
  return [{ key: `command:${commandId}`, label: label ?? command.label, shortcut: command.shortcut, run: () => commands.run(commandId) }];
}
const paletteActions = $derived<PaletteAction[]>([
  ...commandAction("view.present", paletteLabels.present),
  ...commandAction("view.focusMode"),
  { key: "columns-all", label: paletteLabels.columnsAll, run: () => layout.setColumnDisplay("all") },
  { key: "columns-keys", label: paletteLabels.columnsKeys, run: () => layout.setColumnDisplay("keys") },
  { key: "columns-names", label: paletteLabels.columnsNames, run: () => layout.setColumnDisplay("names") },
  { key: "labels-none", label: paletteLabels.labelsNone, run: () => layout.setLineLabels("none") },
  { key: "labels-kind", label: paletteLabels.labelsKind, run: () => layout.setLineLabels("kind") },
  { key: "labels-name", label: paletteLabels.labelsName, run: () => layout.setLineLabels("name") },
  ...commandAction("view.zoomToSelection"),
  { key: "reset-positions", label: messages.resetAllPositions, run: () => (layout.isResetPositionsDialogOpen = true) },
  ...commandAction("view.collapseAllTables", messages.collapseAllCanvasTables),
  ...commandAction("view.expandAllTables", messages.expandAllCanvasTables),
  ...commandActions(editorCommandList, paletteLeadCommandIds),
]);
const paletteTables = $derived(
  index.tables.map((table) => ({ id: table.id, name: table.name, columnCount: table.column_count })),
);
/** Part 7b answers column searches from the core. */
const findPaletteColumns: PaletteColumnFinder = () => [];
```

(If `view.focusMode`'s label getter reads state, `$derived` re-reads it on each open; that is enough.)

- `handleShortcut`, right after the presenting branch:

```ts
const hasModifier = event.metaKey || event.ctrlKey;
if (
  hasModifier &&
  !event.shiftKey &&
  event.key.toLowerCase() === "k" &&
  !isInMenuOrDialog(event.target)
) {
  event.preventDefault();
  isCommandPaletteOpen = true;
  return;
}
```

- Render next to `<ShortcutsSheet>`:

```svelte
<CommandPalette
  isOpen={isCommandPaletteOpen}
  onOpenChange={(isOpen) => (isCommandPaletteOpen = isOpen)}
  actions={paletteActions}
  tables={paletteTables}
  findColumns={findPaletteColumns}
  onGoToTable={(tableId) => {
    canvas.revealTableInList(tableId);
    locateTable(tableId);
  }}
  onGoToColumn={(tableId, columnId) => {
    locateTable(tableId);
    canvas.editColumn(tableId, columnId);
  }}
/>
```

(Use the real names of the canvas state's `revealTableInList` and `editColumn` as they are reachable in this file; they are defined in the `new CanvasState({...})` options at `:158` and `:168`.)

### 5. `apps/web/tests/e2e/command-palette.spec.ts` (new)

Header comment in the style of the presentation specs. Locators:

```ts
const palette = (page: Page) => page.getByRole("dialog", { name: "Command palette" });
const search = (page: Page) => palette(page).getByRole("combobox", { name: "Search actions, tables and columns" });
const options = (page: Page) => palette(page).getByRole("option");
const modifier = process.platform === "darwin" ? "Meta" : "Control";
const firstActions = [
  "Present",
  "Focus on the selection",
  "Show every column",
  "Show key columns only",
  "Show table names only",
  "Hide line labels",
  "Label lines with their kind",
  "Label lines with their constraint name",
];
```

Tests, one `test.describe` per side (titles exact):

1. `NV-03.1 Ctrl/Cmd+K opens the palette with the view actions first; Escape closes` : `openSample`; press `${modifier}+k`; `search` is focused; the first 8 options' text starts with `firstActions` in order (read `options(page).allTextContents()` and check each starts with the expected label); Escape; `palette` count 0.
2. `NV-03.1 Up, Down and Enter run the chosen action` : open; type `table names`; Down then Up leaves the first option `aria-selected="true"`; Enter; palette closed and every table card shows its name only (as `canvas-behavior.spec.ts` checks Names only: `grep -n "names" ` there for the assertion, or check a card has no column rows).
3. `NV-03.1 the palette offers Reset all positions` : open; type `reset all`; Enter; the reset dialog (`getByRole("alertdialog")` or `dialog` with "reset all positions" text, as `preview-fixes-reset-fit.spec.ts` finds it) is visible; Escape.
4. `NV-03.1 a table name goes to the table, opened in the Tables list and on screen` : open; type `orders`; the Tables group shows `orders` with its column count; Enter on it (Down until the option with text starting `orders` is selected, or click it); palette closed; the table is selected (card `ring-2`, as part 3 checks) and the Tables list shows it open; the card is inside the canvas region.

## Steps

1. `git pull`; Code sections 1 to 4; `bun run check`; `bunx --bun vitest run src/lib/features/canvas-ui` in `apps/web`.
2. Clean stop point: if the session is getting long, stop here with Handoff "stopped after step 1" (the palette works but has no spec yet).
3. Write the spec (Code section 5).
4. Commit `feat:[#96] the command palette on the real editor, shared with the preview`, push, wait for CI (`gh pr checks 445 --watch`), fix what this part broke in this session.

## Done when

- Ctrl/Cmd+K opens the palette on the real editor with the same first actions as the preview; actions and tables work; the preview's palette behaves as before.
- `command-palette.spec.ts` passes on both sides in CI, with the other shards green.

## Review before ending

- `grep -n "design-preview" apps/web/src/lib/features/canvas-ui/command-palette.svelte` finds nothing.
- Add a CHANGELOG.md line under Unreleased for the command palette.
- Tick this part in README Status (with the date) and rewrite README Handoff: where `findPaletteColumns` is, for part 7b.
