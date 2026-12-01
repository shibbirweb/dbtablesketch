<script lang="ts">
  // The command palette, Ctrl/Cmd+K (feature 26): one search over actions (the menus' commands
  // and the preview's own), tables and columns. Up and Down move, Enter runs or goes there,
  // Escape closes. A table opens in the Tables list and the canvas scrolls to it; a column also
  // puts the cursor in its name.
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import type { EditorCommand } from "#lib/commands/command-registry.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";

  type Props = { commands: EditorCommand[] };

  let { commands }: Props = $props();
  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  const labels = messages.commandPalette;

  type PaletteEntry = {
    key: string;
    group: "actions" | "tables" | "columns";
    label: string;
    detail?: string;
    shortcut?: string;
    run: () => void;
  };

  let query = $state("");
  let activeIndex = $state(0);
  let searchField = $state<HTMLInputElement | null>(null);

  /** The preview's own actions, beside the menus' commands. */
  const previewActions = $derived<PaletteEntry[]>([
    {
      key: "present",
      group: "actions",
      label: labels.actions.present,
      run: () => editor.startPresenting(),
    },
    {
      key: "focus",
      group: "actions",
      label: editor.isFocusModeOn ? labels.actions.stopFocus : labels.actions.focus,
      shortcut: "F",
      run: () => (editor.isFocusModeOn = !editor.isFocusModeOn),
    },
    {
      key: "columns-all",
      group: "actions",
      label: labels.actions.columnsAll,
      run: () => (editor.columnDisplay = "all"),
    },
    {
      key: "columns-keys",
      group: "actions",
      label: labels.actions.columnsKeys,
      run: () => (editor.columnDisplay = "keys"),
    },
    {
      key: "columns-names",
      group: "actions",
      label: labels.actions.columnsNames,
      run: () => (editor.columnDisplay = "names"),
    },
    {
      key: "labels-none",
      group: "actions",
      label: labels.actions.labelsNone,
      run: () => (editor.lineLabels = "none"),
    },
    {
      key: "labels-kind",
      group: "actions",
      label: labels.actions.labelsKind,
      run: () => (editor.lineLabels = "kind"),
    },
    {
      key: "labels-name",
      group: "actions",
      label: labels.actions.labelsName,
      run: () => (editor.lineLabels = "name"),
    },
    {
      key: "zoom-selection",
      group: "actions",
      label: messages.zoomToSelection,
      shortcut: "Shift+2",
      run: () => editor.zoomToSelection(),
    },
    {
      key: "reset-positions",
      group: "actions",
      label: messages.resetAllPositions,
      run: () => (editor.isResetPositionsDialogOpen = true),
    },
    {
      key: "collapse-all",
      group: "actions",
      label: messages.collapseAllCanvasTables,
      run: () =>
        diagram.setTablesCollapsed(
          diagram.tables.map((table) => table.id),
          true,
        ),
    },
    {
      key: "expand-all",
      group: "actions",
      label: messages.expandAllCanvasTables,
      run: () =>
        diagram.setTablesCollapsed(
          diagram.tables.map((table) => table.id),
          false,
        ),
    },
  ]);

  const entries = $derived.by((): PaletteEntry[] => {
    const menuActions: PaletteEntry[] = commands
      .filter((command) => command.run && (command.isAvailable?.() ?? true))
      .map((command) => ({
        key: `command:${command.id}`,
        group: "actions",
        label: command.label,
        shortcut: command.shortcut,
        run: () => command.run?.(),
      }));
    const tables: PaletteEntry[] = diagram.tables.map((table) => ({
      key: `table:${table.id}`,
      group: "tables",
      label: table.name,
      detail: messages.columnCount(table.columns.length),
      run: () => editor.locateTable(table.id),
    }));
    const columns: PaletteEntry[] = diagram.tables.flatMap((table) =>
      table.columns.map((column) => ({
        key: `column:${column.id}`,
        group: "columns" as const,
        label: `${table.name}.${column.name}`,
        detail: column.type,
        run: () => {
          editor.locateTable(table.id);
          editor.editColumn(table.id, column.id);
        },
      })),
    );
    const search = query.trim().toLowerCase();
    const matches = (entry: PaletteEntry) =>
      search === "" || entry.label.toLowerCase().includes(search);
    const limit = (list: PaletteEntry[], count: number) => list.filter(matches).slice(0, count);
    return [
      ...limit([...previewActions, ...menuActions], search === "" ? 8 : 10),
      ...limit(tables, search === "" ? 6 : 10),
      ...(search === "" ? [] : limit(columns, 10)),
    ];
  });

  $effect(() => {
    // A new search starts at the first result.
    void query;
    activeIndex = 0;
  });

  $effect(() => {
    if (editor.isCommandPaletteOpen) {
      query = "";
      requestAnimationFrame(() => searchField?.focus());
    }
  });

  function runEntry(entry: PaletteEntry | undefined) {
    if (!entry) {
      return;
    }
    editor.isCommandPaletteOpen = false;
    entry.run();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      activeIndex = Math.min(entries.length - 1, activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      activeIndex = Math.max(0, activeIndex - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      runEntry(entries[activeIndex]);
    }
  }
</script>

<Dialog.Root
  open={editor.isCommandPaletteOpen}
  onOpenChange={(open) => (editor.isCommandPaletteOpen = open)}
>
  <Dialog.Content class="top-[18%] translate-y-0 gap-0 p-0 sm:max-w-lg" showCloseButton={false}>
    <Dialog.Title class="sr-only">{labels.title}</Dialog.Title>
    <Dialog.Description class="sr-only">{labels.description}</Dialog.Description>
    <input
      bind:this={searchField}
      bind:value={query}
      role="combobox"
      aria-expanded="true"
      aria-controls="command-palette-results"
      aria-activedescendant={entries[activeIndex] ? `command-palette-${activeIndex}` : undefined}
      aria-label={labels.search}
      placeholder={labels.placeholder}
      class="h-12 w-full border-b bg-transparent px-4 text-sm outline-none placeholder:text-muted-foreground"
      onkeydown={handleKeyDown}
    />
    <ul
      id="command-palette-results"
      role="listbox"
      aria-label={labels.results}
      class="max-h-80 overflow-y-auto p-1.5"
    >
      {#each entries as entry, index (entry.key)}
        {#if index === 0 || entries[index - 1]?.group !== entry.group}
          <li
            role="presentation"
            class="px-2 pt-2 pb-1 text-[11px] font-semibold text-muted-foreground"
          >
            {labels.groups[entry.group]}
          </li>
        {/if}
        <!-- The search field handles the keyboard (combobox); options take the pointer. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li
          id="command-palette-{index}"
          role="option"
          aria-selected={index === activeIndex}
          class="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm aria-selected:bg-accent"
          onpointermove={() => (activeIndex = index)}
          onclick={() => runEntry(entry)}
        >
          <span class="min-w-0 flex-1 truncate {entry.group === 'actions' ? '' : 'font-mono'}"
            >{entry.label}</span
          >
          {#if entry.detail}
            <span class="shrink-0 font-mono text-xs text-muted-foreground">{entry.detail}</span>
          {/if}
          {#if entry.shortcut}
            <kbd
              class="shrink-0 rounded border bg-muted px-1.5 font-mono text-[11px] text-muted-foreground"
            >
              {formatShortcut(entry.shortcut)}
            </kbd>
          {/if}
        </li>
      {:else}
        <li role="presentation" class="px-2 py-6 text-center text-sm text-muted-foreground">
          {labels.noResults}
        </li>
      {/each}
    </ul>
  </Dialog.Content>
</Dialog.Root>
