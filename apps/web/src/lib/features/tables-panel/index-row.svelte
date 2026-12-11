<script lang="ts">
  // One index in a table's index section (IX-02, IX-03): a grip to drag it to a new place (or
  // Alt and an arrow key), its type (Primary key, Unique, Index), its columns in order, its name
  // (empty uses the generated one, shortened on export, IX-05) and Delete. Every change is one
  // undo step through IndexActions.
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import type { Index, Table } from "@dbtablesketch/core-protocol";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { useIndexActions } from "#lib/commands/index-actions.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useAnnouncer } from "#lib/state/announcer.svelte.ts";

  import { indexColumnIds, indexKinds, indexLabel, type IndexKind } from "./index-section.ts";

  type Props = {
    table: Table;
    index: Index;
    listedPosition: number;
    listedCount: number;
    isDragged: boolean;
    isDragging: boolean;
    shiftY: number;
    onGripPointerDown: (event: PointerEvent) => void;
  };

  let {
    table,
    index,
    listedPosition,
    listedCount,
    isDragged,
    isDragging,
    shiftY,
    onGripPointerDown,
  }: Props = $props();

  const actions = useIndexActions();
  const announcer = useAnnouncer();
  const labels = messages.indexEditing;
  const shownName = $derived(indexLabel(table, index));
  const columnIds = $derived(indexColumnIds(index));

  function toggleColumn(columnId: string, isPicked: boolean) {
    const next = isPicked
      ? [...columnIds, columnId]
      : columnIds.filter((pickedId) => pickedId !== columnId);
    void actions.setColumns(table, index, next);
  }

  async function moveBy(offset: number) {
    const target = listedPosition + offset;
    if (target < 0 || target >= listedCount) {
      return;
    }
    const isMoved = await actions.moveIndex(table, index, target);
    if (isMoved) {
      announcer.say(labels.movedTo(shownName, target + 1, listedCount));
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    const isGrip = (event.target as HTMLElement).closest("[data-index-grip]") !== null;
    if ((event.key === "ArrowUp" || event.key === "ArrowDown") && (event.altKey || isGrip)) {
      event.preventDefault();
      void moveBy(event.key === "ArrowUp" ? -1 : 1);
    }
  }

  const fieldClass =
    "h-8 min-w-0 rounded-md border bg-background px-2 font-mono text-[12.5px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:opacity-60";
  const iconButton =
    "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<li
  class="group/index rounded-md {isDragged
    ? 'relative z-10 bg-card shadow-lg ring-1 ring-blueprint/50 select-none'
    : isDragging
      ? 'motion-safe:transition-transform motion-safe:duration-150'
      : ''}"
  style={isDragging ? `transform: translateY(${shiftY}px);` : undefined}
  data-index-editor={index.id}
  onkeydown={handleKeyDown}
>
  <div class="flex items-center gap-1">
    <button
      type="button"
      data-index-grip={index.id}
      class="-mr-0.5 flex h-8 w-3.5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground opacity-0 group-focus-within/index:opacity-100 group-hover/index:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none active:cursor-grabbing disabled:invisible pointer-coarse:opacity-100"
      aria-label={labels.gripOf(shownName)}
      title={labels.gripOf(shownName)}
      disabled={!actions.isEditable || listedCount < 2}
      onpointerdown={onGripPointerDown}
    >
      <GripVerticalIcon aria-hidden="true" class="size-3.5" />
    </button>
    <select
      class="{fieldClass} w-[6.5rem] shrink-0 px-1 font-sans"
      aria-label={labels.kindOf(shownName)}
      value={index.kind}
      disabled={!actions.isEditable}
      onchange={(event) => {
        const select = event.currentTarget;
        const previousKind = index.kind;
        void actions.setKind(table, index, select.value as IndexKind).then(() => {
          // A refused change (a second primary key, IX-02.2) shows the kind it still has.
          select.value = previousKind === index.kind ? previousKind : index.kind;
        });
      }}
    >
      {#each indexKinds as kind (kind)}
        <option value={kind}>{labels.kinds[kind]}</option>
      {/each}
    </select>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        class="{fieldClass} flex min-w-0 flex-1 items-center truncate text-left"
        aria-label={labels.columnsOf(shownName)}
        disabled={!actions.isEditable}
        data-index-columns={index.id}
      >
        <span class="truncate">
          ({columnIds
            .map((columnId) => table.columns.find((column) => column.id === columnId)?.name ?? "")
            .join(", ")})
        </span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content class="w-56" align="start">
        <DropdownMenu.Label class="text-xs text-muted-foreground">
          {labels.newIndexColumns}
        </DropdownMenu.Label>
        {#each table.columns as column (column.id)}
          <DropdownMenu.CheckboxItem
            checked={columnIds.includes(column.id)}
            closeOnSelect={false}
            onCheckedChange={(isPicked) => toggleColumn(column.id, isPicked)}
          >
            <span class="font-mono text-[12.5px]">{column.name}</span>
          </DropdownMenu.CheckboxItem>
        {/each}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger class={iconButton} aria-label={messages.columnMoreOf(shownName)}>
        <EllipsisIcon aria-hidden="true" class="size-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content class="w-56" align="end">
        <DropdownMenu.Item
          variant="destructive"
          disabled={!actions.isEditable}
          onSelect={() => void actions.deleteIndex(table, index)}
        >
          <Trash2Icon aria-hidden="true" />{labels.deleteIndex(shownName)}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </div>
  <input
    class="{fieldClass} mt-1 ml-4 w-[calc(100%-1rem-2.25rem)] text-[11.5px] text-muted-foreground"
    value={index.name ?? ""}
    placeholder={shownName}
    spellcheck="false"
    autocomplete="off"
    aria-label={labels.nameOf(shownName)}
    disabled={!actions.isEditable}
    onchange={(event) => void actions.rename(table, index, event.currentTarget.value)}
  />
</li>
