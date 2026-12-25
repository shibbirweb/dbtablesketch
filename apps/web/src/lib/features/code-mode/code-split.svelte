<script lang="ts">
  // The canvas, the code editor, or both with a divider between them (CM-01, CM-02): the editor is
  // left or right of the canvas (CM-01.5), each side keeps 280 px where there is room for both, and
  // the editor's width is remembered (LayoutState). Going between Canvas and Split, or changing the
  // side, leaves the canvas on the page, so its zoom and place stay. The editor comes before or
  // after it in the document too, so Tab and F6 go from left to right (CM-01.6).
  import type { Snippet } from "svelte";

  import type { CodeEditorSide } from "#lib/features/diagrams/view-preferences.svelte.ts";
  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";
  import { splitSideMinimumWidth, type LayoutState } from "#lib/state/layout-state.svelte.ts";

  type Props = {
    layout: Pick<LayoutState, "shownView" | "codeEditorWidth" | "setCodeEditorWidth">;
    /** Where the editor is in Split (ViewPreferences). */
    editorSide: CodeEditorSide;
    /** Given the divider, which belongs in the editor's region, so F6 goes on from it. */
    codePane: Snippet<[Snippet]>;
    canvas: Snippet;
  };

  let { layout, editorSide, codePane, canvas }: Props = $props();

  let fullWidth = $state(0);
  let editorWidth = $state(0);
  /** The canvas's least width and the line beside the editor. */
  const canvasShare = splitSideMinimumWidth + 1;
  const largestWidth = $derived(Math.max(splitSideMinimumWidth, fullWidth - canvasShare));
  /** What a move to the right adds to the editor's width. */
  const widthDirection = $derived(editorSide === "left" ? 1 : -1);
  let resizeStart: { pointerX: number; width: number } | null = null;

  function resizeTo(width: number) {
    layout.setCodeEditorWidth(Math.min(width, largestWidth));
  }

  function startResize(event: PointerEvent) {
    resizeStart = { pointerX: event.clientX, width: editorWidth };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function moveResize(event: PointerEvent) {
    if (resizeStart) {
      resizeTo(resizeStart.width + widthDirection * (event.clientX - resizeStart.pointerX));
    }
  }

  function resizeWithKeyboard(event: KeyboardEvent) {
    const direction = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (direction !== 0) {
      event.preventDefault();
      resizeTo(editorWidth + widthDirection * direction * (event.shiftKey ? 48 : 16));
    }
  }
</script>

{#snippet divider()}
  {#if layout.shownView === "split"}
    <!-- A focusable separator is the WAI-ARIA window splitter, an interactive widget. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={codeModeMessages.resizeEditor}
      aria-valuemin={splitSideMinimumWidth}
      aria-valuemax={largestWidth}
      aria-valuenow={editorWidth}
      tabindex="0"
      class="absolute inset-y-0 {editorSide === 'left'
        ? '-right-1'
        : '-left-1'} z-30 w-2 cursor-col-resize after:absolute after:inset-y-0 after:left-[3px] after:w-0.5 hover:after:bg-blueprint/50 focus-visible:outline-none focus-visible:after:bg-blueprint"
      onpointerdown={startResize}
      onpointermove={moveResize}
      onpointerup={() => (resizeStart = null)}
      onpointercancel={() => (resizeStart = null)}
      onlostpointercapture={() => (resizeStart = null)}
      onkeydown={resizeWithKeyboard}
    ></div>
  {/if}
{/snippet}

{#snippet editor()}
  <div
    bind:clientWidth={editorWidth}
    class="relative flex min-w-0 {layout.shownView === 'split'
      ? `box-content shrink-0 ${editorSide === 'left' ? 'border-r' : 'border-l'}`
      : 'flex-1'}"
    style:width={layout.shownView === "split"
      ? `max(min(${splitSideMinimumWidth}px, 50%), min(${layout.codeEditorWidth}px, 100% - ${canvasShare}px))`
      : undefined}
  >
    {@render codePane(divider)}
  </div>
{/snippet}

<div class="flex min-w-0 flex-1" bind:clientWidth={fullWidth}>
  {#if layout.shownView !== "canvas" && editorSide === "left"}
    {@render editor()}
  {/if}
  {#if layout.shownView !== "code"}
    <!-- The canvas's controls wrap in Split, where they may be wider than the canvas. -->
    <div
      data-split={layout.shownView === "split"}
      class="group/canvas-side flex min-w-0 flex-1 data-[split=true]:overflow-hidden"
    >
      {@render canvas()}
    </div>
  {/if}
  {#if layout.shownView !== "canvas" && editorSide === "right"}
    {@render editor()}
  {/if}
</div>
