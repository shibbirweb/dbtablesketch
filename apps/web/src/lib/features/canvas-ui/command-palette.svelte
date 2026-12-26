<script lang="ts">
  // The command palette, Ctrl/Cmd+K (NV-03, NV-08.2, feature 26): one search over actions, tables,
  // columns and other diagrams, given by the editor that renders it. Up and Down move, Enter runs
  // or goes there, Escape closes. A table opens in the Tables list and the canvas scrolls to it; a
  // column also puts the cursor in its name.
  import { untrack } from "svelte";

  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import type { DiagramSwitch, OtherDiagram } from "#lib/features/diagrams/diagram-switch.ts";
  import { messages } from "#lib/i18n/en.ts";

  import type {
    PaletteAction,
    PaletteColumn,
    PaletteColumnFinder,
    PaletteTable,
  } from "./command-palette-entries.ts";

  type Props = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    actions: PaletteAction[];
    tables: PaletteTable[];
    findColumns: PaletteColumnFinder;
    onGoToTable: (tableId: string) => void;
    onGoToColumn: (tableId: string, columnId: string) => void;
    /** The diagrams a search can open (NV-08.2). */
    diagramSwitch: DiagramSwitch;
  };

  let {
    isOpen,
    onOpenChange,
    actions,
    tables,
    findColumns,
    onGoToTable,
    onGoToColumn,
    diagramSwitch,
  }: Props = $props();
  const labels = messages.commandPalette;

  type PaletteEntry = {
    key: string;
    group: "actions" | "tables" | "columns" | "diagrams";
    label: string;
    detail?: string;
    shortcut?: string;
    run: () => void;
  };

  let query = $state("");
  let activeIndex = $state(0);
  let searchField = $state<HTMLInputElement | null>(null);
  let columnMatches = $state<PaletteColumn[]>([]);
  let diagrams = $state.raw<OtherDiagram[]>([]);

  // Columns come from the editor's finder, which may answer later: only the latest search's
  // answer is kept.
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

  const entries = $derived.by((): PaletteEntry[] => {
    const actionEntries: PaletteEntry[] = actions.map((action) => ({
      ...action,
      group: "actions",
    }));
    const tableEntries: PaletteEntry[] = tables.map((table) => ({
      key: `table:${table.id}`,
      group: "tables",
      label: table.name,
      detail: messages.columnCount(table.columnCount),
      run: () => onGoToTable(table.id),
    }));
    const columnEntries: PaletteEntry[] = columnMatches.map((column) => ({
      key: `column:${column.id}`,
      group: "columns",
      label: `${column.tableName}.${column.name}`,
      detail: column.type,
      run: () => onGoToColumn(column.tableId, column.id),
    }));
    const diagramEntries: PaletteEntry[] = diagrams.map((diagram) => ({
      key: `diagram:${diagram.id}`,
      group: "diagrams",
      label: diagram.name,
      detail: diagram.detail,
      run: () => diagramSwitch.open(diagram.id),
    }));
    const search = query.trim().toLowerCase();
    const matches = (entry: PaletteEntry) =>
      search === "" || entry.label.toLowerCase().includes(search);
    const limit = (list: PaletteEntry[], count: number) => list.filter(matches).slice(0, count);
    return [
      ...limit(actionEntries, search === "" ? 8 : 10),
      ...limit(tableEntries, search === "" ? 6 : 10),
      ...(search === "" ? [] : limit(columnEntries, 10)),
      ...(search === "" ? [] : limit(diagramEntries, 10)),
    ];
  });

  $effect(() => {
    // A new search starts at the first result.
    void query;
    activeIndex = 0;
  });

  $effect(() => {
    if (isOpen) {
      query = "";
      untrack(() => void readDiagrams());
      requestAnimationFrame(() => searchField?.focus());
    }
  });

  /** Once per opening, not per letter; the palette goes on without a list that cannot be read. */
  async function readDiagrams() {
    diagrams = await diagramSwitch.readOthers().catch(() => []);
  }

  /** The entry chosen with Enter or a click; it runs once the dialog has closed (D5). */
  let pendingEntry: PaletteEntry | null = null;

  function runEntry(entry: PaletteEntry | undefined) {
    if (!entry) {
      return;
    }
    pendingEntry = entry;
    onOpenChange(false);
  }

  /**
   * When the palette closes after an entry was chosen, the entry runs now and the dialog does not
   * give the focus back, so going to a column leaves the cursor in its name (owner, D5).
   */
  function handleCloseAutoFocus(event: Event) {
    const entry = pendingEntry;
    pendingEntry = null;
    if (entry) {
      event.preventDefault();
      entry.run();
    }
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

<Dialog.Root open={isOpen} {onOpenChange}>
  <Dialog.Content
    class="top-[18%] translate-y-0 gap-0 p-0 sm:max-w-lg"
    showCloseButton={false}
    onCloseAutoFocus={handleCloseAutoFocus}
  >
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
          <span
            class={[
              "min-w-0 flex-1 truncate",
              (entry.group === "tables" || entry.group === "columns") && "font-mono",
            ]}
            dir={entry.group === "diagrams" ? "auto" : undefined}>{entry.label}</span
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
