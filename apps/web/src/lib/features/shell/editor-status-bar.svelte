<script lang="ts">
  // The status bar (11-ui-architecture.md, Editor layout): dialect, object counts and issues.
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import type { Snippet } from "svelte";

  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  type Props = {
    dialect: string;
    tableCount: number;
    columnCount: number;
    relationshipCount: number;
    warningCount: number;
    /** The sample diagram's design preview says so. */
    isDesignPreview?: boolean;
    /** Replaces the dialect badge (the design preview's dialect switch). */
    dialectControl?: Snippet;
    /** The memory and performance summary (PF-02.1), passed by the real editor only. */
    memorySummary?: Snippet;
  };

  let {
    dialect,
    tableCount,
    columnCount,
    relationshipCount,
    warningCount,
    isDesignPreview = false,
    dialectControl,
    memorySummary,
  }: Props = $props();
  const editor = useLayoutState();
</script>

<footer
  data-testid="status-bar"
  data-editor-region="status-bar"
  class="flex h-7 shrink-0 items-center gap-4 border-t bg-card px-3 font-mono text-[11px] text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
>
  {#if dialectControl}
    {@render dialectControl()}
  {:else}
    <span class="rounded border px-1.5 text-foreground">{dialect}</span>
  {/if}
  <span>{messages.statusTables(tableCount)}</span>
  <span class="hidden sm:inline">{messages.statusColumns(columnCount)}</span>
  <span class="hidden sm:inline">{messages.statusRelationships(relationshipCount)}</span>
  {#if isDesignPreview}
    <span class="hidden rounded bg-blueprint-soft px-1.5 text-blueprint md:inline">
      {messages.designPreviewBadge}
    </span>
  {/if}
  {#if memorySummary}
    <div class="ml-auto flex items-center">
      {@render memorySummary()}
    </div>
  {/if}
  <button
    type="button"
    class={["flex items-center gap-1 text-warning hover:underline", !memorySummary && "ml-auto"]}
    onclick={() => editor.showRightPanelTab("issues")}
  >
    <TriangleAlertIcon aria-hidden="true" class="size-3" />
    {messages.statusWarnings(warningCount)}
  </button>
</footer>
