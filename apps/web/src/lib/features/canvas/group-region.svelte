<script lang="ts">
  // A table group on the canvas (GR-01): a tinted region around its tables with the group's name
  // in a header strip. Dragging the header moves every table in the group; double-clicking the
  // name renames it.
  import FolderIcon from "@lucide/svelte/icons/folder";
  import { tick } from "svelte";

  import type { SampleGroup } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { groupHeaderHeight, type Rectangle } from "./table-geometry.ts";

  type Props = {
    group: SampleGroup;
    region: Rectangle;
    tableCount: number;
    isSelected: boolean;
    onHeaderPointerDown: (event: PointerEvent, groupId: string) => void;
    onRename: (groupId: string, name: string) => void;
  };

  let { group, region, tableCount, isSelected, onHeaderPointerDown, onRename }: Props = $props();

  let isRenaming = $state(false);
  let nameField = $state<HTMLInputElement | null>(null);

  async function startRenaming() {
    isRenaming = true;
    await tick();
    nameField?.select();
  }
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
    ondblclick={startRenaming}
    onkeydown={(event) => {
      if (!isRenaming && event.key === "F2") {
        event.preventDefault();
        void startRenaming();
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
</div>
