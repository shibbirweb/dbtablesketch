<script lang="ts">
  // The editor's canvas region: the Svelte Flow view, the add toolbar at the top (CV-11), the
  // controls with the minimap above them at the bottom right (CV-04, drawn from the light index,
  // as the design preview docks it), and the first-run tips in the middle of an editable diagram
  // with no tables (CV-24), as in the preview, and the Reset all positions confirmation (CV-05.1)
  // the controls' `...` menu opens; confirming lays the diagram out in the core (CV-05.2) and
  // fits the view. While presenting (CV-20) the toolbar, tips, minimap and controls give way to
  // the presentation bar, as in the preview. An error boundary keeps the rest of the editor
  // usable if drawing fails (11-ui-architecture.md, Errors). A canvas that is only looked at
  // (VH-03.1) has no add toolbar, tips or Reset all positions.
  import FolderPlusIcon from "@lucide/svelte/icons/folder-plus";
  import StickyNoteIcon from "@lucide/svelte/icons/sticky-note";
  import Table2Icon from "@lucide/svelte/icons/table-2";
  import { SvelteFlowProvider } from "@xyflow/svelte";
  import { tick, type Snippet } from "svelte";

  import { useCommandRegistry } from "#lib/commands/command-registry.ts";
  import { useTableActions } from "#lib/commands/table-actions.svelte.ts";
  import CanvasMinimap from "#lib/features/canvas-ui/canvas-minimap.svelte";
  import SchemaPauseNotice from "#lib/features/canvas-ui/schema-pause-notice.svelte";
  import CanvasTips from "#lib/features/canvas-ui/canvas-tips.svelte";
  import PresentationBar from "#lib/features/canvas-ui/presentation/presentation-bar.svelte";
  import ResetPositionsDialogView from "#lib/features/canvas-ui/reset-positions-dialog-view.svelte";
  import {
    contentBoundsOf,
    minimapBoundsAround,
    minimapViewFrame,
    type MinimapShape,
  } from "#lib/features/canvas-ui/minimap-geometry.ts";
  import { noteColorNames } from "#lib/features/canvas-ui/note-styles.ts";
  import { tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";
  import { leaveRegionOnTab } from "#lib/features/shell/focus-outside-region.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import type { RenderCache } from "#lib/state/render-cache.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import { detailForZoom } from "./canvas-geometry.ts";
  import CanvasControls from "./canvas-controls.svelte";
  import CanvasView from "./canvas-view.svelte";
  import { groupRegionFor } from "./flow-elements.ts";
  import { useCanvasState } from "./canvas-state.svelte.ts";

  type Props = {
    session: CoreSession;
    index: DiagramIndex;
    renderCache: RenderCache;
    documentVersion: number;
    /** Levels of detail and rectangles when zoomed out, from Preferences (CV-25). */
    isOptimizedViewOn: boolean;
    /** Shown in place of the minimap and the controls, as in the embed (SH-03.2). */
    controls?: Snippet | undefined;
  };

  let { session, index, renderCache, documentVersion, isOptimizedViewOn, controls }: Props =
    $props();

  const commands = useCommandRegistry();
  const tableActions = useTableActions();
  const canvas = useCanvasState();
  const layout = useLayoutState();
  const viewport = useViewportState();

  // The minimap's shapes, from the light index, as the design preview's minimap has them: every
  // table at its full size in its color, every group's region and the minimap's bounds from the
  // tables as the column display draws them (CV-22: key columns only, or the header alone) or the
  // name-only level below 25% does (the header alone, PF-01.2, D3), and every note (a note color
  // from another file is drawn yellow, the default, as on the canvas).
  /** Only flips at the cut-off, so a zoom within one level does not rebuild the boxes. */
  const isNameOnlyLevel = $derived(
    viewport.zoom > 0 && detailForZoom(viewport.zoom, isOptimizedViewOn) === "compact",
  );
  const drawnTableBoxes = $derived(
    new Map(
      index.tables.map((table) => [
        table.id,
        {
          x: table.x,
          y: table.y,
          w: table.w,
          h:
            layout.columnDisplay === "names" || isNameOnlyLevel
              ? tableHeaderHeight
              : layout.columnDisplay === "keys"
                ? table.keys_h
                : table.h,
        },
      ]),
    ),
  );
  const minimapGroupRegions = $derived(
    index.groups.flatMap((group): MinimapShape[] => {
      const region =
        groupRegionFor(index.tablesOf(group.id), (tableId) => drawnTableBoxes.get(tableId)) ??
        index.groupRegionOf(group.id);
      return region
        ? [
            {
              id: group.id,
              x: region.x,
              y: region.y,
              width: region.w,
              height: region.h,
              color: canvas.colorOf("group", group.id, group.color),
            },
          ]
        : [];
    }),
  );
  const minimapTables = $derived(
    index.tables.map((table): MinimapShape => ({
      id: table.id,
      x: table.x,
      y: table.y,
      width: table.w,
      height: table.h,
      color: canvas.colorOf("table", table.id, table.color),
    })),
  );
  const minimapNotes = $derived(
    [...index.entries.values()]
      .filter((entry) => entry.kind === "note")
      .map((note): MinimapShape => ({
        id: note.id,
        x: note.x,
        y: note.y,
        width: note.w,
        height: note.h,
        color: `var(--note-${
          canvas.changeMarks
            ? "gray"
            : note.color && (noteColorNames as readonly string[]).includes(note.color)
              ? note.color
              : "yellow"
        })`,
      })),
  );
  const minimapBounds = $derived(
    minimapBoundsAround(
      contentBoundsOf([
        ...[...drawnTableBoxes.values()].map((box) => ({
          x: box.x,
          y: box.y,
          width: box.w,
          height: box.h,
        })),
        ...minimapNotes,
        ...minimapGroupRegions,
      ]),
    ),
  );
  const minimapFrame = $derived.by(() => {
    const zoom = viewport.zoom > 0 ? viewport.zoom : 1;
    return minimapViewFrame(minimapBounds, {
      x: -viewport.x / zoom,
      y: -viewport.y / zoom,
      width: viewport.width / zoom,
      height: viewport.height / zoom,
    });
  });
  /**
   * Reset all positions, confirmed (CV-05.2): one core change, then the view fits the new layout
   * once it is drawn, as the design preview does.
   */
  async function resetAllPositions() {
    layout.isResetPositionsDialogOpen = false;
    if (await tableActions.resetAllPositions()) {
      await tick();
      commands.run("view.fitToView");
    }
  }
  /** Of its own on each canvas: the editor's stays on the page behind compare mode's (VH-05). */
  const canvasId = $props.id();
  const helpId = `canvas-help-${canvasId}`;
  const toolbarButton =
    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint";
</script>

<!-- The region takes Tab only while F6 or Escape has focused it (TH-04.5). -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  aria-label={messages.canvas.label}
  aria-describedby={helpId}
  data-editor-region="canvas"
  class="relative min-h-0 min-w-0 flex-1 bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
  onkeydown={leaveRegionOnTab}
>
  <!-- Read with the region (TH-04.5); Svelte Flow drops its own node description while its
       keyboard handling is off. -->
  <p id={helpId} class="sr-only">{messages.canvas.help}</p>
  <svelte:boundary>
    <SvelteFlowProvider>
      <CanvasView {session} {index} {renderCache} {documentVersion} {isOptimizedViewOn} />
    </SvelteFlowProvider>
    {#snippet failed(error)}
      <p class="p-6 text-sm text-destructive" role="alert">{(error as Error).message}</p>
    {/snippet}
  </svelte:boundary>

  {#if layout.isPresenting}
    <PresentationBar drawing={layout.presentation} onStop={() => layout.stopPresenting()} />
  {:else}
    {#if !canvas.isViewOnly}
      <div
        role="toolbar"
        aria-label={messages.canvas.toolbar}
        class="absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border bg-card p-1 shadow-sm"
      >
        <button
          type="button"
          class={toolbarButton}
          title="{messages.addTable} (T)"
          disabled={!commands.isAvailable("edit.addTable")}
          onclick={() => commands.run("edit.addTable")}
        >
          <Table2Icon aria-hidden="true" class="size-3.5" />{messages.addTable}
        </button>
        <button
          type="button"
          class={toolbarButton}
          title="{messages.addNote} (N)"
          disabled={!commands.isAvailable("edit.addNote")}
          onclick={() => commands.run("edit.addNote")}
        >
          <StickyNoteIcon aria-hidden="true" class="size-3.5" />{messages.addNote}
        </button>
        <button
          type="button"
          class={toolbarButton}
          title={messages.groupSelectedTablesHint}
          disabled={!commands.isAvailable("edit.group")}
          onclick={() => commands.run("edit.group")}
        >
          <FolderPlusIcon aria-hidden="true" class="size-3.5" />{messages.addGroup}
        </button>
      </div>
    {/if}

    {#if canvas.schemaPauseReason !== null}
      <SchemaPauseNotice reason={canvas.schemaPauseReason} />
    {/if}

    {#if documentVersion > 0 && index.tables.length === 0 && commands.isAvailable("edit.addTable") && !layout.areCanvasTipsHidden}
      <CanvasTips
        onAddTable={() => commands.run("edit.addTable")}
        onShowShortcuts={() => commands.run("help.keyboardShortcuts")}
        onHide={() => layout.hideCanvasTips()}
      />
    {/if}

    <div
      class="pointer-events-none absolute right-3 bottom-3 z-20 flex flex-col items-end gap-2 group-data-[split=true]/canvas-side:left-3"
    >
      {#if controls === undefined && layout.isMinimapOpen}
        <div class="pointer-events-auto max-lg:hidden">
          <CanvasMinimap
            bounds={minimapBounds}
            groupRegions={minimapGroupRegions}
            tables={minimapTables}
            notes={minimapNotes}
            viewRectangle={minimapFrame}
            onNavigate={(diagramX, diagramY) => viewport.jumpTo(diagramX, diagramY)}
          />
        </div>
      {/if}
      <div class="pointer-events-auto">
        {#if controls}{@render controls()}{:else}<CanvasControls />{/if}
      </div>
    </div>
  {/if}
</section>

{#if !canvas.isViewOnly}
  <ResetPositionsDialogView
    isOpen={layout.isResetPositionsDialogOpen}
    onOpenChange={(isOpen) => (layout.isResetPositionsDialogOpen = isOpen)}
    onConfirm={resetAllPositions}
  />
{/if}
