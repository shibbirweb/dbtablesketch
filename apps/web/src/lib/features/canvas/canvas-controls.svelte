<script lang="ts">
  // The control bar at the bottom right of the canvas: select and pan tools, undo and redo,
  // zoom out, the zoom level (click for 100%), zoom in and fit to view (CV-17), and a menu for
  // snap to grid (CV-14) and Show comments (CO-12.3). The buttons run the same registry commands
  // as the menus and keys.
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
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
  class="flex items-center gap-0.5 rounded-lg border bg-card p-1 shadow-sm"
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
  <button
    type="button"
    class={controlButton}
    aria-label={messages.zoomOut}
    title="{messages.zoomOut} (-)"
    onclick={() => viewport.zoomOut()}
  >
    <MinusIcon aria-hidden="true" class="size-4" />
  </button>
  <button
    type="button"
    class="h-8 w-12 rounded-md text-center font-mono text-xs hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    title={messages.resetZoom}
    data-testid="zoom-level"
    onclick={() => viewport.zoomTo(1)}
  >
    {Math.round(viewport.zoom * 100)}%<span class="sr-only">{messages.zoomLevelAction}</span>
  </button>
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
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class={controlButton} aria-label={messages.moreCanvasOptions}>
      <EllipsisIcon aria-hidden="true" class="size-4" />
    </DropdownMenu.Trigger>
    <DropdownMenu.Content class="w-52" side="top" align="end">
      <DropdownMenu.CheckboxItem
        checked={layout.isSnapToGridOn}
        onCheckedChange={() => layout.toggleSnapToGrid()}
      >
        {messages.menus.snapToGrid}
      </DropdownMenu.CheckboxItem>
      <DropdownMenu.CheckboxItem
        checked={layout.areCommentsShown}
        onCheckedChange={() => commands.run("view.comments")}
      >
        {messages.menus.showComments}
      </DropdownMenu.CheckboxItem>
    </DropdownMenu.Content>
  </DropdownMenu.Root>
</div>
