<script lang="ts">
  // The control bar at the bottom right of the canvas: select and pan tools, undo and redo,
  // zoom out, the zoom level (its menu: steps, fit and zoom to selection, CV-17.4), zoom in and
  // fit to view (CV-17), Show comments (CO-12.3) and, as in the design preview, a menu for the
  // minimap (CV-04), snap to grid (CV-14), focus mode (CV-21), the column display (CV-22), line
  // labels (RL-10.3), collapsing or expanding every table (CV-12), zoom to selection (SE-08.2)
  // and Reset all positions (CV-05.1). The buttons run the same registry commands as the menus
  // and keys. A canvas that is only looked at (VH-03.1) has no undo, snap or layout changes.
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import MessageSquareTextIcon from "@lucide/svelte/icons/message-square-text";
  import HandIcon from "@lucide/svelte/icons/hand";
  import MaximizeIcon from "@lucide/svelte/icons/maximize";
  import MinusIcon from "@lucide/svelte/icons/minus";
  import MousePointer2Icon from "@lucide/svelte/icons/mouse-pointer-2";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import Redo2Icon from "@lucide/svelte/icons/redo-2";
  import Undo2Icon from "@lucide/svelte/icons/undo-2";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { useCommandRegistry } from "#lib/commands/command-registry.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import { isLineLabels } from "#lib/features/canvas-ui/line-label.ts";

  import { useCanvasState } from "./canvas-state.svelte.ts";

  const commands = useCommandRegistry();
  const canvas = useCanvasState();
  const layout = useLayoutState();
  const viewport = useViewportState();

  const controlButton =
    "inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint";
</script>

<div
  role="toolbar"
  aria-label={messages.canvasControls}
  class="flex items-center gap-0.5 rounded-lg border bg-card p-1 shadow-sm group-data-[split=true]/canvas-side:flex-wrap"
>
  <button
    type="button"
    class={controlButton}
    aria-pressed={canvas.tool === "select"}
    aria-label={messages.selectTool}
    title="{messages.selectTool} (V)"
    onclick={() => (canvas.tool = "select")}
  >
    <MousePointer2Icon aria-hidden="true" class="size-4" />
  </button>
  <button
    type="button"
    class={controlButton}
    aria-pressed={canvas.tool === "pan"}
    aria-label={messages.panTool}
    title="{messages.panTool} (H, {messages.orHoldSpace})"
    onclick={() => (canvas.tool = "pan")}
  >
    <HandIcon aria-hidden="true" class="size-4" />
  </button>
  <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
  {#if !canvas.isViewOnly}
    <button
      type="button"
      class={controlButton}
      aria-label={messages.menus.undo}
      title="{messages.menus.undo} ({formatShortcut('Mod+Z')})"
      disabled={!commands.isAvailable("edit.undo")}
      onclick={() => commands.run("edit.undo")}
    >
      <Undo2Icon aria-hidden="true" class="size-4" />
    </button>
    <button
      type="button"
      class={controlButton}
      aria-label={messages.menus.redo}
      title="{messages.menus.redo} ({formatShortcut('Mod+Shift+Z')})"
      disabled={!commands.isAvailable("edit.redo")}
      onclick={() => commands.run("edit.redo")}
    >
      <Redo2Icon aria-hidden="true" class="size-4" />
    </button>
    <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
  {/if}
  <button
    type="button"
    class={controlButton}
    aria-label={messages.zoomOut}
    title="{messages.zoomOut} (-)"
    onclick={() => viewport.zoomOut()}
  >
    <MinusIcon aria-hidden="true" class="size-4" />
  </button>
  <!-- The zoom level opens the design preview's zoom menu (CV-17.4): steps, fit to view and
       zoom to selection (SE-08.2), each the registry command its shortcut runs. -->
  <DropdownMenu.Root>
    <DropdownMenu.Trigger
      class="h-8 w-12 rounded-md text-center font-mono text-xs hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      title={messages.zoomMenu.title}
      data-zoom-level
      data-testid="zoom-level"
    >
      {Math.round(viewport.zoom * 100)}%<span class="sr-only">{messages.zoomMenu.title}</span>
    </DropdownMenu.Trigger>
    <DropdownMenu.Content class="w-48" side="top" align="center">
      {#each [0.5, 0.75, 1, 1.5, 2] as zoomStep (zoomStep)}
        <DropdownMenu.Item
          onSelect={() =>
            zoomStep === 1 ? commands.run("view.resetZoom") : viewport.zoomTo(zoomStep)}
        >
          {Math.round(zoomStep * 100)}%
          {#if zoomStep === 1}
            <DropdownMenu.Shortcut class="font-mono tracking-normal">
              {formatShortcut("Mod+0")}
            </DropdownMenu.Shortcut>
          {/if}
        </DropdownMenu.Item>
      {/each}
      <DropdownMenu.Separator />
      <DropdownMenu.Item onSelect={() => commands.run("view.fitToView")}>
        {messages.fitToView}
        <DropdownMenu.Shortcut class="font-mono tracking-normal">
          {formatShortcut("Shift+1")}
        </DropdownMenu.Shortcut>
      </DropdownMenu.Item>
      <DropdownMenu.Item onSelect={() => commands.run("view.zoomToSelection")}>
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
    onclick={() => viewport.zoomIn()}
  >
    <PlusIcon aria-hidden="true" class="size-4" />
  </button>
  <button
    type="button"
    class={controlButton}
    aria-label={messages.fitToView}
    title="{messages.fitToView} ({formatShortcut('Shift+1')})"
    onclick={() => commands.run("view.fitToView")}
  >
    <MaximizeIcon aria-hidden="true" class="size-4" />
  </button>
  <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
  <button
    type="button"
    class={controlButton}
    aria-pressed={layout.areCommentsShown}
    aria-label={messages.showComments}
    title={messages.showComments}
    onclick={() => commands.run("view.comments")}
  >
    <MessageSquareTextIcon aria-hidden="true" class="size-4" />
  </button>
  <!-- The design preview's menu. -->
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class={controlButton} aria-label={messages.moreCanvasOptions}>
      <EllipsisIcon aria-hidden="true" class="size-4" />
    </DropdownMenu.Trigger>
    <DropdownMenu.Content class="w-52" side="top" align="end">
      <DropdownMenu.CheckboxItem
        checked={layout.isMinimapOpen}
        onCheckedChange={() => commands.run("view.minimap")}
      >
        {messages.minimap}
        <DropdownMenu.Shortcut class="font-mono tracking-normal">
          {formatShortcut("Alt+M")}
        </DropdownMenu.Shortcut>
      </DropdownMenu.CheckboxItem>
      {#if !canvas.isViewOnly}
        <DropdownMenu.CheckboxItem
          checked={layout.isSnapToGridOn}
          onCheckedChange={() => layout.toggleSnapToGrid()}
        >
          {messages.menus.snapToGrid}
        </DropdownMenu.CheckboxItem>
      {/if}
      <DropdownMenu.CheckboxItem
        checked={layout.isFocusModeOn}
        onCheckedChange={() => commands.run("view.focusMode")}
      >
        {messages.focusMode}
        <DropdownMenu.Shortcut class="font-mono tracking-normal">F</DropdownMenu.Shortcut>
      </DropdownMenu.CheckboxItem>
      <DropdownMenu.Separator />
      <DropdownMenu.Label class="text-xs text-muted-foreground">
        {messages.columnDisplay.title}
      </DropdownMenu.Label>
      <DropdownMenu.RadioGroup
        value={layout.columnDisplay}
        onValueChange={(value) => {
          if (value === "all" || value === "keys" || value === "names") {
            layout.setColumnDisplay(value);
          }
        }}
      >
        <DropdownMenu.RadioItem value="all" closeOnSelect>
          {messages.columnDisplay.all}
        </DropdownMenu.RadioItem>
        <DropdownMenu.RadioItem value="keys" closeOnSelect>
          {messages.columnDisplay.keys}
        </DropdownMenu.RadioItem>
        <DropdownMenu.RadioItem value="names" closeOnSelect>
          {messages.columnDisplay.names}
        </DropdownMenu.RadioItem>
      </DropdownMenu.RadioGroup>
      <DropdownMenu.Label class="text-xs text-muted-foreground">
        {messages.lineLabels.title}
      </DropdownMenu.Label>
      <DropdownMenu.RadioGroup
        value={layout.lineLabels}
        onValueChange={(value) => {
          if (isLineLabels(value)) {
            layout.setLineLabels(value);
          }
        }}
      >
        <DropdownMenu.RadioItem value="none" closeOnSelect>
          {messages.lineLabels.none}
        </DropdownMenu.RadioItem>
        <DropdownMenu.RadioItem value="kind" closeOnSelect>
          {messages.lineLabels.kind}
        </DropdownMenu.RadioItem>
        <DropdownMenu.RadioItem value="name" closeOnSelect>
          {messages.lineLabels.name}
        </DropdownMenu.RadioItem>
      </DropdownMenu.RadioGroup>
      <DropdownMenu.Label class="text-xs text-muted-foreground">
        {messages.menus.grid}
      </DropdownMenu.Label>
      <DropdownMenu.RadioGroup
        value={layout.gridStyle}
        onValueChange={(value) => {
          if (value === "lines" || value === "dots") {
            layout.setGridStyle(value);
          }
        }}
      >
        <DropdownMenu.RadioItem value="lines" closeOnSelect>
          {messages.menus.gridLines}
        </DropdownMenu.RadioItem>
        <DropdownMenu.RadioItem value="dots" closeOnSelect>
          {messages.menus.gridDots}
        </DropdownMenu.RadioItem>
      </DropdownMenu.RadioGroup>
      <DropdownMenu.Separator />
      {#if !canvas.isViewOnly}
        <DropdownMenu.Item
          disabled={!commands.isAvailable("view.collapseAllTables")}
          onSelect={() => commands.run("view.collapseAllTables")}
        >
          {messages.collapseAllCanvasTables}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          disabled={!commands.isAvailable("view.expandAllTables")}
          onSelect={() => commands.run("view.expandAllTables")}
        >
          {messages.expandAllCanvasTables}
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Item onSelect={() => commands.run("view.zoomToSelection")}>
        {messages.zoomToSelection}
        <DropdownMenu.Shortcut class="font-mono tracking-normal">
          {formatShortcut("Shift+2")}
        </DropdownMenu.Shortcut>
      </DropdownMenu.Item>
      {#if !canvas.isViewOnly}
        <DropdownMenu.Separator />
        <DropdownMenu.Item
          disabled={!canvas.isEditable}
          onSelect={() => (layout.isResetPositionsDialogOpen = true)}
        >
          {messages.resetAllPositions}…
        </DropdownMenu.Item>
      {/if}
    </DropdownMenu.Content>
  </DropdownMenu.Root>
</div>
