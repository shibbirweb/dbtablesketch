<script lang="ts">
  // A table group on the canvas (GR-01): a tinted region around its tables with the group's name
  // in a header strip. Dragging the header moves every table in the group; double-clicking the
  // name (or F2) renames it. When selected, a toggle above the header's right end opens a toolbar
  // with the group's color (GR-05.2), Rename and Delete, like a note's. The toggle and toolbar keep
  // their screen size at any zoom and sit above the region, so they never cover its tables.
  import FolderIcon from "@lucide/svelte/icons/folder";
  import PaletteIcon from "@lucide/svelte/icons/palette";
  import PencilIcon from "@lucide/svelte/icons/pencil";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import { tick } from "svelte";

  import {
    groupColorNames,
    type GroupColorName,
    type SampleGroup,
  } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { groupHeaderHeight, type Rectangle } from "./table-geometry.ts";

  type Props = {
    group: SampleGroup;
    region: Rectangle;
    tableCount: number;
    isSelected: boolean;
    /** The canvas zoom, so the toolbar and its toggle stay the same size on screen. */
    zoom: number;
    /** Set when the toolbar or the Inspector asks for the name field on the canvas. */
    startRenaming: boolean;
    isToolbarShown: boolean;
    onHeaderPointerDown: (event: PointerEvent, groupId: string) => void;
    onRename: (groupId: string, name: string) => void;
    onRenamingStarted: () => void;
    onToggleToolbar: () => void;
    onColorChange: (groupId: string, color: GroupColorName) => void;
    onDelete: (groupId: string) => void;
  };

  let {
    group,
    region,
    tableCount,
    isSelected,
    zoom,
    startRenaming,
    isToolbarShown,
    onHeaderPointerDown,
    onRename,
    onRenamingStarted,
    onToggleToolbar,
    onColorChange,
    onDelete,
  }: Props = $props();

  let isRenaming = $state(false);
  let nameField = $state<HTMLInputElement | null>(null);

  async function rename() {
    isRenaming = true;
    await tick();
    nameField?.focus();
    nameField?.select();
  }

  $effect(() => {
    if (startRenaming) {
      onRenamingStarted();
      void rename();
    }
  });
</script>

<div
  data-group-region={group.id}
  class="pointer-events-none absolute rounded-xl border-2 border-dashed"
  style="left: {region.x}px; top: {region.y}px; width: {region.width}px; height: {region.height}px; --group-color: var(--table-{group.color}); border-color: color-mix(in oklab, var(--group-color) {isSelected
    ? 70
    : 35}%, transparent); background: color-mix(in oklab, var(--group-color) 6%, transparent);"
>
  <div
    role="button"
    tabindex="0"
    aria-pressed={isSelected}
    aria-label={messages.groupLabel(group.name, tableCount)}
    onpointerdown={(event) => {
      if (!isRenaming) {
        onHeaderPointerDown(event, group.id);
      }
    }}
    ondblclick={rename}
    onkeydown={(event) => {
      if (!isRenaming && event.key === "F2") {
        event.preventDefault();
        void rename();
      }
    }}
    class="pointer-events-auto flex cursor-grab items-center gap-1.5 rounded-t-[10px] px-3 font-mono text-[12px] font-semibold text-foreground select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing"
    style="height: {groupHeaderHeight}px; background: color-mix(in oklab, var(--group-color) 14%, transparent);"
  >
    <FolderIcon aria-hidden="true" class="size-3.5 shrink-0" style="color: var(--group-color);" />
    {#if isRenaming}
      <input
        bind:this={nameField}
        aria-label={messages.groupName}
        value={group.name}
        class="h-6 min-w-0 flex-1 rounded border bg-card px-1.5 font-mono text-[12px] outline-none focus-visible:border-ring"
        onpointerdown={(event) => event.stopPropagation()}
        onkeydown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") {
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            isRenaming = false;
          }
        }}
        onblur={(event) => {
          if (isRenaming) {
            onRename(group.id, event.currentTarget.value);
          }
          isRenaming = false;
        }}
      />
    {:else}
      <span class="truncate">{group.name}</span>
      <span class="font-normal text-muted-foreground">{tableCount}</span>
    {/if}
  </div>

  {#if isSelected && !isRenaming}
    <button
      type="button"
      data-canvas-control
      aria-pressed={isToolbarShown}
      aria-label={messages.groupToolbarToggle}
      title={messages.groupToolbarToggle}
      class="pointer-events-auto absolute z-30 flex size-7 items-center justify-center rounded-md border bg-popover text-muted-foreground shadow-sm hover:text-foreground aria-pressed:border-blueprint aria-pressed:text-blueprint"
      style="left: {region.width}px; top: 0; transform: scale({1 /
        zoom}) translate(-100%, calc(-100% - 6px)); transform-origin: top left;"
      onpointerdown={(event) => event.stopPropagation()}
      ondblclick={(event) => event.stopPropagation()}
      onclick={onToggleToolbar}
    >
      <PaletteIcon aria-hidden="true" class="size-4" />
    </button>

    {#if isToolbarShown}
      <!-- Opens to the left of the toggle, in the same row, so it never covers the toggle that
           closes it (the same placement as a note's toolbar). -->
      <div
        data-canvas-control
        role="toolbar"
        aria-label={messages.groupTools}
        tabindex="-1"
        class="pointer-events-auto absolute z-30 flex items-center gap-1 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
        style="left: {region.width}px; top: 0; transform: scale({1 /
          zoom}) translate(calc(-100% - 34px), calc(-100% - 3px)); transform-origin: top left; font-size: 12px;"
        onpointerdown={(event) => event.stopPropagation()}
        ondblclick={(event) => event.stopPropagation()}
      >
        <div role="radiogroup" aria-label={messages.groupColor} class="flex items-center gap-0.5">
          {#each groupColorNames as colorName (colorName)}
            <button
              type="button"
              role="radio"
              aria-checked={group.color === colorName}
              aria-label={messages.tableColors[colorName]}
              title={messages.tableColors[colorName]}
              class="flex size-6 items-center justify-center rounded-md hover:bg-accent aria-checked:ring-2 aria-checked:ring-blueprint"
              onclick={() => onColorChange(group.id, colorName)}
            >
              <span
                aria-hidden="true"
                class="size-4 rounded-[3px]"
                style="background: var(--table-{colorName});"
              ></span>
            </button>
          {/each}
        </div>
        <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
        <button
          type="button"
          class="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label={messages.renameGroup}
          title={messages.renameGroup}
          onclick={rename}
        >
          <PencilIcon aria-hidden="true" class="size-3.5" />
        </button>
        <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
        <button
          type="button"
          class="flex size-6 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
          aria-label={messages.deleteGroup}
          title={messages.deleteGroup}
          onclick={() => onDelete(group.id)}
        >
          <Trash2Icon aria-hidden="true" class="size-3.5" />
        </button>
      </div>
    {/if}
  {/if}
</div>
