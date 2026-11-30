<script lang="ts">
  // The editor's canvas region: the Svelte Flow view, the add toolbar at the top (CV-11; notes
  // and groups join with their slices) and the controls at the bottom right. An error boundary
  // keeps the rest of the editor usable if drawing fails (11-ui-architecture.md, Errors).
  import Table2Icon from "@lucide/svelte/icons/table-2";
  import { SvelteFlowProvider } from "@xyflow/svelte";

  import { messages } from "#lib/i18n/en.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import type { RenderCache } from "#lib/state/render-cache.svelte.ts";

  import CanvasControls from "./canvas-controls.svelte";
  import { useCanvasState } from "./canvas-state.svelte.ts";
  import CanvasView from "./canvas-view.svelte";

  type Props = {
    session: CoreSession;
    index: DiagramIndex;
    renderCache: RenderCache;
    documentVersion: number;
  };

  let { session, index, renderCache, documentVersion }: Props = $props();

  const canvas = useCanvasState();
  const toolbarButton =
    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint";
</script>

<section aria-label={messages.canvas.label} class="relative min-h-0 min-w-0 flex-1 bg-canvas">
  <svelte:boundary>
    <SvelteFlowProvider>
      <CanvasView {session} {index} {renderCache} {documentVersion} />
    </SvelteFlowProvider>
    {#snippet failed(error)}
      <p class="p-6 text-sm text-destructive" role="alert">{(error as Error).message}</p>
    {/snippet}
  </svelte:boundary>

  <div
    role="toolbar"
    aria-label={messages.canvas.toolbar}
    class="absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border bg-card p-1 shadow-sm"
  >
    <button
      type="button"
      class={toolbarButton}
      title="{messages.canvas.addTable} (T)"
      aria-pressed={canvas.isPlacingTable}
      disabled={!canvas.isEditable}
      onclick={() => (canvas.isPlacingTable = !canvas.isPlacingTable)}
    >
      <Table2Icon aria-hidden="true" class="size-3.5" />{messages.canvas.addTable}
    </button>
  </div>

  <div class="pointer-events-none absolute right-3 bottom-3 z-20 flex flex-col items-end gap-2">
    <div class="pointer-events-auto">
      <CanvasControls />
    </div>
  </div>
</section>
