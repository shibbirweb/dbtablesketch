<script lang="ts" module>
  /** A color the toolbar offers: its palette name, its name for people and the CSS to draw it. */
  export type GroupColorChoice = { name: string; label: string; swatch: string };
</script>

<script lang="ts">
  // A table group on the canvas (GR-01, GR-09), the design preview's, shared by both canvases: a
  // tinted region around its tables with the group's name in a header strip. Pressing the header
  // starts the canvas's group move (the canvas moves every table in the group); double-clicking
  // the name (or F2) renames it. When selected, a toggle above the header's right end opens a
  // toolbar with the group's color, Rename and Delete, like a note's. The toggle and toolbar keep
  // their screen size at any zoom and sit above the region, so they never cover its tables.
  import PaletteIcon from "@lucide/svelte/icons/palette";
  import PencilIcon from "@lucide/svelte/icons/pencil";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import { tick, type Snippet } from "svelte";

  import { messages } from "#lib/i18n/en.ts";

  import type { ChangeMark } from "./change-marks.ts";
  import GroupRegionView from "./group-region-view.svelte";

  type Props = {
    id: string;
    name: string;
    /** A CSS color for the border, tint, header and icon: `var(--table-blue)`. */
    color: string;
    /** The palette name of the group's color, marked in the toolbar; none for another color. */
    colorName: string | undefined;
    colors: readonly GroupColorChoice[];
    /** The region's width, where the toggle and the toolbar line up. */
    width: number;
    tableCount: number;
    isSelected: boolean;
    /** What compare mode says of the group (VH-05.2). */
    change?: ChangeMark;
    /** The canvas zoom, so the toolbar and its toggle stay the same size on screen. */
    zoom: number;
    /** Set when the toolbar, the menu or the Inspector asks for the name field on the canvas. */
    startRenaming: boolean;
    isToolbarShown: boolean;
    /** Whether the group can be changed here (a read-only diagram has no toolbar or renaming). */
    isEditable?: boolean;
    /**
     * Draws the toggle and toolbar somewhere else, given them as a snippet: the real canvas puts
     * them in its front layer, above the lines, where the preview's sit. They are placed as if
     * inside the region (their container must have the region's box).
     */
    controlsLayer?: Snippet<[Snippet]>;
    class?: string;
    style?: string;
    onHeaderPointerDown: (event: PointerEvent, groupId: string) => void;
    onRename: (groupId: string, name: string) => void;
    onRenamingStarted: () => void;
    onToggleToolbar: () => void;
    onColorChange: (groupId: string, colorName: string) => void;
    onDelete: (groupId: string) => void;
  };

  let {
    id,
    name,
    color,
    colorName,
    colors,
    width,
    tableCount,
    isSelected,
    change,
    zoom,
    startRenaming,
    isToolbarShown,
    isEditable = true,
    controlsLayer,
    class: extraClass = "",
    style: extraStyle = "",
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
    if (!isEditable) {
      return;
    }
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

{#snippet controls()}
  <button
    type="button"
    data-canvas-control
    data-group-controls={id}
    aria-pressed={isToolbarShown}
    aria-label={messages.groupToolbarToggle}
    title={messages.groupToolbarToggle}
    class="nodrag nopan pointer-events-auto absolute z-30 flex size-7 items-center justify-center rounded-md border bg-popover text-muted-foreground shadow-sm hover:text-foreground aria-pressed:border-blueprint aria-pressed:text-blueprint"
    style="left: {width}px; top: 0; transform: scale({1 /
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
      data-group-controls={id}
      role="toolbar"
      aria-label={messages.groupTools}
      tabindex="-1"
      class="nodrag nopan pointer-events-auto absolute z-30 flex items-center gap-1 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
      style="left: {width}px; top: 0; transform: scale({1 /
        zoom}) translate(calc(-100% - 34px), calc(-100% - 3px)); transform-origin: top left; font-size: 12px;"
      onpointerdown={(event) => event.stopPropagation()}
      ondblclick={(event) => event.stopPropagation()}
    >
      <div role="radiogroup" aria-label={messages.groupColor} class="flex items-center gap-0.5">
        {#each colors as colorChoice (colorChoice.name)}
          <button
            type="button"
            role="radio"
            aria-checked={colorName === colorChoice.name}
            aria-label={colorChoice.label}
            title={colorChoice.label}
            class="flex size-6 items-center justify-center rounded-md hover:bg-accent aria-checked:ring-2 aria-checked:ring-blueprint"
            onclick={() => onColorChange(id, colorChoice.name)}
          >
            <span
              aria-hidden="true"
              class="size-4 rounded-[3px]"
              style="background: {colorChoice.swatch};"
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
        onclick={() => onDelete(id)}
      >
        <Trash2Icon aria-hidden="true" class="size-3.5" />
      </button>
    </div>
  {/if}
{/snippet}

{#snippet nameEditor()}
  <input
    bind:this={nameField}
    aria-label={messages.groupName}
    value={name}
    class="nodrag nopan h-6 min-w-0 flex-1 rounded border bg-card px-1.5 font-mono text-[12px] outline-none focus-visible:border-ring"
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
        onRename(id, event.currentTarget.value);
      }
      isRenaming = false;
    }}
  />
{/snippet}

<GroupRegionView
  {id}
  {name}
  {color}
  {tableCount}
  {isSelected}
  {change}
  class={extraClass}
  style={extraStyle}
  headerAttributes={{
    onpointerdown: (event) => {
      if (!isRenaming) {
        onHeaderPointerDown(event, id);
      }
    },
    ondblclick: rename,
    onkeydown: (event) => {
      if (!isRenaming && event.key === "F2") {
        event.preventDefault();
        void rename();
      } else if (event.key === "Delete" || event.key === "Backspace") {
        // A focused header is a button, and the preview deletes nothing from a button other than
        // a table or note (owner, 2026-12-03: match the preview).
        event.stopPropagation();
      }
    },
  }}
  headerContent={isRenaming ? nameEditor : undefined}
>
  {#if isSelected && !isRenaming && isEditable}
    {#if controlsLayer}
      {@render controlsLayer(controls)}
    {:else}
      {@render controls()}
    {/if}
  {/if}
</GroupRegionView>
