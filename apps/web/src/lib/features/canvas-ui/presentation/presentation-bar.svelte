<script lang="ts">
  // Presentation mode's floating tool bar (feature 5): pan, pen, highlighter, laser, arrow, box
  // and eraser; the pen colors and stroke sizes; Undo and Clear all for the drawings; and Stop
  // presenting (Escape does the same). Drawings are never saved. Every button shows its name in a
  // tooltip on hover and keyboard focus, rendered in the bar so it stays in the canvas landmark.
  import ArrowUpRightIcon from "@lucide/svelte/icons/arrow-up-right";
  import EraserIcon from "@lucide/svelte/icons/eraser";
  import HandIcon from "@lucide/svelte/icons/hand";
  import HighlighterIcon from "@lucide/svelte/icons/highlighter";
  import MaximizeIcon from "@lucide/svelte/icons/maximize";
  import MinimizeIcon from "@lucide/svelte/icons/minimize";
  import PenLineIcon from "@lucide/svelte/icons/pen-line";
  import PointerIcon from "@lucide/svelte/icons/pointer";
  import SquareIcon from "@lucide/svelte/icons/square";
  import TypeIcon from "@lucide/svelte/icons/type";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import Undo2Icon from "@lucide/svelte/icons/undo-2";
  import XIcon from "@lucide/svelte/icons/x";

  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import BarTooltip from "./bar-tooltip.svelte";
  import {
    type DrawingColorName,
    drawingColorNames,
    type PresentationDrawing,
    type PresentationTool,
    strokeSizes,
  } from "./presentation-drawing.svelte.ts";

  let {
    drawing,
    onStop,
  }: {
    /** The drawing state the bar reads and changes (tool, color, size, strokes, undo, clear). */
    drawing: PresentationDrawing;
    /** Called by Stop presenting; the editor leaves presentation mode. */
    onStop: () => void;
  } = $props();
  const labels = messages.presentation;

  const tools: { tool: PresentationTool; icon: typeof HandIcon }[] = [
    { tool: "pan", icon: HandIcon },
    { tool: "pen", icon: PenLineIcon },
    { tool: "highlighter", icon: HighlighterIcon },
    { tool: "laser", icon: PointerIcon },
    { tool: "arrow", icon: ArrowUpRightIcon },
    { tool: "box", icon: SquareIcon },
    { tool: "text", icon: TypeIcon },
    { tool: "eraser", icon: EraserIcon },
  ];
  const colorTokens: Record<DrawingColorName, string> = {
    red: "var(--table-rose)",
    blue: "var(--table-blue)",
    green: "var(--table-green)",
    amber: "var(--table-amber)",
    ink: "var(--foreground)",
  };
  const sizeDots = { thin: 4, medium: 7, thick: 11 };

  /** Full screen from the bar (the browser's own, so Escape or F11 also leaves it). */
  let isFullScreen = $state(typeof document !== "undefined" && document.fullscreenElement !== null);

  function toggleFullScreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  }

  const barButton =
    "flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40 aria-checked:bg-blueprint-soft aria-checked:text-blueprint";
</script>

<svelte:document onfullscreenchange={() => (isFullScreen = document.fullscreenElement !== null)} />

<Tooltip.Provider delayDuration={300}>
  <div
    role="toolbar"
    aria-label={labels.tools}
    data-presentation-bar
    class="absolute inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100%-2rem)] flex-wrap items-center justify-center gap-1 rounded-xl border bg-popover/95 p-1.5 text-popover-foreground shadow-lg backdrop-blur"
  >
    <div role="radiogroup" aria-label={labels.toolGroup} class="flex items-center gap-0.5">
      {#each tools as { tool, icon: ToolIcon } (tool)}
        <BarTooltip label={labels.toolNames[tool]}>
          {#snippet children(triggerProps)}
            <button
              {...triggerProps}
              type="button"
              role="radio"
              aria-checked={drawing.tool === tool}
              aria-label={labels.toolNames[tool]}
              class={barButton}
              onclick={() => (drawing.tool = tool)}
            >
              <ToolIcon aria-hidden="true" class="size-4" />
            </button>
          {/snippet}
        </BarTooltip>
      {/each}
    </div>
    <span aria-hidden="true" class="mx-0.5 h-6 w-px bg-border"></span>
    <div role="radiogroup" aria-label={labels.colorGroup} class="flex items-center gap-0.5">
      {#each drawingColorNames as colorName (colorName)}
        <BarTooltip label={labels.colorNames[colorName]}>
          {#snippet children(triggerProps)}
            <button
              {...triggerProps}
              type="button"
              role="radio"
              aria-checked={drawing.color === colorName}
              aria-label={labels.colorNames[colorName]}
              class="{barButton} size-7"
              onclick={() => (drawing.color = colorName)}
            >
              <span
                aria-hidden="true"
                class="size-4 rounded-full border border-border"
                style="background: {colorTokens[colorName]};"
              ></span>
            </button>
          {/snippet}
        </BarTooltip>
      {/each}
    </div>
    <span aria-hidden="true" class="mx-0.5 h-6 w-px bg-border"></span>
    <div role="radiogroup" aria-label={labels.sizeGroup} class="flex items-center gap-0.5">
      {#each strokeSizes as strokeSize (strokeSize)}
        {@const sizeName =
          drawing.tool === "text" ? labels.textSizeNames[strokeSize] : labels.sizeNames[strokeSize]}
        <BarTooltip label={sizeName}>
          {#snippet children(triggerProps)}
            <button
              {...triggerProps}
              type="button"
              role="radio"
              aria-checked={drawing.size === strokeSize}
              aria-label={sizeName}
              class="{barButton} size-7"
              onclick={() => (drawing.size = strokeSize)}
            >
              <span
                aria-hidden="true"
                class="rounded-full bg-current"
                style="width: {sizeDots[strokeSize]}px; height: {sizeDots[strokeSize]}px;"
              ></span>
            </button>
          {/snippet}
        </BarTooltip>
      {/each}
    </div>
    <span aria-hidden="true" class="mx-0.5 h-6 w-px bg-border"></span>
    <BarTooltip label={labels.undo}>
      {#snippet children(triggerProps)}
        <button
          {...triggerProps}
          type="button"
          class={barButton}
          aria-label={labels.undo}
          disabled={!drawing.canUndo}
          onclick={() => drawing.undo()}
        >
          <Undo2Icon aria-hidden="true" class="size-4" />
        </button>
      {/snippet}
    </BarTooltip>
    <BarTooltip label={labels.clearAll}>
      {#snippet children(triggerProps)}
        <button
          {...triggerProps}
          type="button"
          class={barButton}
          aria-label={labels.clearAll}
          disabled={drawing.strokes.length === 0}
          onclick={() => drawing.clearAll()}
        >
          <Trash2Icon aria-hidden="true" class="size-4" />
        </button>
      {/snippet}
    </BarTooltip>
    <span aria-hidden="true" class="mx-0.5 h-6 w-px bg-border"></span>
    <BarTooltip label={isFullScreen ? labels.exitFullScreen : labels.fullScreen}>
      {#snippet children(triggerProps)}
        <button
          {...triggerProps}
          type="button"
          class={barButton}
          aria-label={isFullScreen ? labels.exitFullScreen : labels.fullScreen}
          aria-pressed={isFullScreen}
          data-full-screen-toggle
          onclick={toggleFullScreen}
        >
          {#if isFullScreen}
            <MinimizeIcon aria-hidden="true" class="size-4" />
          {:else}
            <MaximizeIcon aria-hidden="true" class="size-4" />
          {/if}
        </button>
      {/snippet}
    </BarTooltip>
    <BarTooltip label={labels.stopHint}>
      {#snippet children(triggerProps)}
        <button
          {...triggerProps}
          type="button"
          class="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          onclick={() => onStop()}
        >
          <XIcon aria-hidden="true" class="size-4" />{labels.stop}
        </button>
      {/snippet}
    </BarTooltip>
  </div>
</Tooltip.Provider>
