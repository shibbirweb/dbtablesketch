<script lang="ts">
  // The canvas control bar at the bottom right: select and pan tools, undo and redo, zoom out,
  // the zoom level (click for 100%), zoom in, fit to view, and a menu for the minimap and snap to
  // grid. Every button has a tooltip-style title with its shortcut.
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import HandIcon from "@lucide/svelte/icons/hand";
  import MaximizeIcon from "@lucide/svelte/icons/maximize";
  import MessageSquareTextIcon from "@lucide/svelte/icons/message-square-text";
  import MinusIcon from "@lucide/svelte/icons/minus";
  import MousePointer2Icon from "@lucide/svelte/icons/mouse-pointer-2";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import Redo2Icon from "@lucide/svelte/icons/redo-2";
  import Undo2Icon from "@lucide/svelte/icons/undo-2";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { messages } from "#lib/i18n/en.ts";

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  const controlButton =
    "inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint";
</script>

<div
  data-canvas-control
  data-canvas-controls
  role="toolbar"
  aria-label={messages.canvasControls}
  class="flex items-center gap-0.5 rounded-lg border bg-card p-1 shadow-sm group-data-[split=true]/canvas-side:flex-wrap"
>
  <button
    type="button"
    class={controlButton}
    aria-pressed={editor.tool === "select"}
    aria-label={messages.selectTool}
    title="{messages.selectTool} (V)"
    onclick={() => (editor.tool = "select")}
  >
    <MousePointer2Icon aria-hidden="true" class="size-4" />
  </button>
  <button
    type="button"
    class={controlButton}
    aria-pressed={editor.tool === "pan"}
    aria-label={messages.panTool}
    title="{messages.panTool} (H, {messages.orHoldSpace})"
    onclick={() => (editor.tool = "pan")}
  >
    <HandIcon aria-hidden="true" class="size-4" />
  </button>
  <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
  <button
    type="button"
    class={controlButton}
    aria-label={messages.menus.undo}
    title="{messages.menus.undo} ({formatShortcut('Mod+Z')})"
    disabled={!diagram.canUndo}
    onclick={() => diagram.undo()}
  >
    <Undo2Icon aria-hidden="true" class="size-4" />
  </button>
  <button
    type="button"
    class={controlButton}
    aria-label={messages.menus.redo}
    title="{messages.menus.redo} ({formatShortcut('Mod+Shift+Z')})"
    disabled={!diagram.canRedo}
    onclick={() => diagram.redo()}
  >
    <Redo2Icon aria-hidden="true" class="size-4" />
  </button>
  <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
  <button
    type="button"
    class={controlButton}
    aria-label={messages.zoomOut}
    title="{messages.zoomOut} (-)"
    onclick={() => editor.zoomOut()}
  >
    <MinusIcon aria-hidden="true" class="size-4" />
  </button>
  <!-- The zoom level opens a zoom menu (feature 34): steps, fit to view, zoom to selection. -->
  <DropdownMenu.Root>
    <DropdownMenu.Trigger
      class="h-8 w-12 rounded-md text-center font-mono text-xs hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      title={messages.zoomMenu.title}
      data-zoom-level
    >
      {Math.round(editor.zoom * 100)}%<span class="sr-only">{messages.zoomMenu.title}</span>
    </DropdownMenu.Trigger>
    <DropdownMenu.Content class="w-48" side="top" align="center">
      {#each [0.5, 0.75, 1, 1.5, 2] as zoomStep (zoomStep)}
        <DropdownMenu.Item onSelect={() => editor.setZoom(zoomStep)}>
          {Math.round(zoomStep * 100)}%
          {#if zoomStep === 1}
            <DropdownMenu.Shortcut class="font-mono tracking-normal">
              {formatShortcut("Mod+0")}
            </DropdownMenu.Shortcut>
          {/if}
        </DropdownMenu.Item>
      {/each}
      <DropdownMenu.Separator />
      <DropdownMenu.Item onSelect={() => editor.fitToView()}>
        {messages.fitToView}
        <DropdownMenu.Shortcut class="font-mono tracking-normal">
          {formatShortcut("Shift+1")}
        </DropdownMenu.Shortcut>
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => editor.zoomToSelection()}>
        {messages.zoomToSelection}
        <DropdownMenu.Shortcut class="font-mono tracking-normal">
          {formatShortcut("Shift+2")}
        </DropdownMenu.Shortcut>
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Root>
  <button
    type="button"
    class={controlButton}
    aria-label={messages.zoomIn}
    title="{messages.zoomIn} (=)"
    onclick={() => editor.zoomIn()}
  >
    <PlusIcon aria-hidden="true" class="size-4" />
  </button>
  <button
    type="button"
    class={controlButton}
    aria-label={messages.fitToView}
    title="{messages.fitToView} ({formatShortcut('Shift+1')})"
    onclick={() => editor.fitToView()}
  >
    <MaximizeIcon aria-hidden="true" class="size-4" />
  </button>
  <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
  <button
    type="button"
    class={controlButton}
    aria-pressed={editor.areCommentsShown}
    aria-label={messages.showComments}
    title={messages.showComments}
    onclick={() => editor.toggleComments()}
  >
    <MessageSquareTextIcon aria-hidden="true" class="size-4" />
  </button>
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class={controlButton} aria-label={messages.moreCanvasOptions}>
      <EllipsisIcon aria-hidden="true" class="size-4" />
    </DropdownMenu.Trigger>
    <DropdownMenu.Content class="w-52" side="top" align="end">
      <DropdownMenu.CheckboxItem
        checked={editor.isMinimapOpen}
        onCheckedChange={() => editor.toggleMinimap()}
      >
        {messages.minimap}
        <DropdownMenu.Shortcut class="font-mono tracking-normal">
          {formatShortcut("Alt+M")}
        </DropdownMenu.Shortcut>
      </DropdownMenu.CheckboxItem>
      <DropdownMenu.CheckboxItem
        checked={editor.isSnapToGridOn}
        onCheckedChange={() => editor.toggleSnapToGrid()}
      >
        {messages.menus.snapToGrid}
      </DropdownMenu.CheckboxItem>
      <DropdownMenu.CheckboxItem
        checked={editor.isFocusModeOn}
        onCheckedChange={() => (editor.isFocusModeOn = !editor.isFocusModeOn)}
      >
        {messages.focusMode}
        <DropdownMenu.Shortcut class="font-mono tracking-normal">F</DropdownMenu.Shortcut>
      </DropdownMenu.CheckboxItem>
      <DropdownMenu.Separator />
      <DropdownMenu.Label class="text-xs text-muted-foreground">
        {messages.columnDisplay.title}
      </DropdownMenu.Label>
      <DropdownMenu.RadioGroup
        value={editor.columnDisplay}
        onValueChange={(value) => {
          if (value === "all" || value === "keys" || value === "names") {
            editor.columnDisplay = value;
          }
        }}
      >
        <DropdownMenu.RadioItem value="all" closeOnSelect
          >{messages.columnDisplay.all}</DropdownMenu.RadioItem
        >
        <DropdownMenu.RadioItem value="keys" closeOnSelect
          >{messages.columnDisplay.keys}</DropdownMenu.RadioItem
        >
        <DropdownMenu.RadioItem value="names" closeOnSelect
          >{messages.columnDisplay.names}</DropdownMenu.RadioItem
        >
      </DropdownMenu.RadioGroup>
      <DropdownMenu.Label class="text-xs text-muted-foreground">
        {messages.lineLabels.title}
      </DropdownMenu.Label>
      <DropdownMenu.RadioGroup
        value={editor.lineLabels}
        onValueChange={(value) => {
          if (value === "none" || value === "kind" || value === "name") {
            editor.lineLabels = value;
          }
        }}
      >
        <DropdownMenu.RadioItem value="none" closeOnSelect
          >{messages.lineLabels.none}</DropdownMenu.RadioItem
        >
        <DropdownMenu.RadioItem value="kind" closeOnSelect
          >{messages.lineLabels.kind}</DropdownMenu.RadioItem
        >
        <DropdownMenu.RadioItem value="name" closeOnSelect
          >{messages.lineLabels.name}</DropdownMenu.RadioItem
        >
      </DropdownMenu.RadioGroup>
      <DropdownMenu.Label class="text-xs text-muted-foreground">
        {messages.menus.grid}
      </DropdownMenu.Label>
      <DropdownMenu.RadioGroup
        value={editor.gridStyle}
        onValueChange={(value) => {
          if (value === "lines" || value === "dots") {
            editor.setGridStyle(value);
          }
        }}
      >
        <DropdownMenu.RadioItem value="lines" closeOnSelect
          >{messages.menus.gridLines}</DropdownMenu.RadioItem
        >
        <DropdownMenu.RadioItem value="dots" closeOnSelect
          >{messages.menus.gridDots}</DropdownMenu.RadioItem
        >
      </DropdownMenu.RadioGroup>
      <DropdownMenu.Separator />
      <DropdownMenu.Item
        onSelect={() =>
          diagram.setTablesCollapsed(
            diagram.tables.map((table) => table.id),
            true,
          )}
      >
        {messages.collapseAllCanvasTables}
      </DropdownMenu.Item>
      <DropdownMenu.Item
        onSelect={() =>
          diagram.setTablesCollapsed(
            diagram.tables.map((table) => table.id),
            false,
          )}
      >
        {messages.expandAllCanvasTables}
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => editor.zoomToSelection()}>
        {messages.zoomToSelection}
        <DropdownMenu.Shortcut class="font-mono tracking-normal">
          {formatShortcut("Shift+2")}
        </DropdownMenu.Shortcut>
      </DropdownMenu.Item>
      <DropdownMenu.Separator />
      <DropdownMenu.Item onSelect={() => (editor.isResetPositionsDialogOpen = true)}>
        {messages.resetAllPositions}…
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Root>
</div>
