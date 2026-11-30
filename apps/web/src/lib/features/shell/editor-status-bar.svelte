<script lang="ts">
  // The status bar (11-ui-architecture.md, Editor layout): dialect, object counts and issues.
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";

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
  };

  let {
    dialect,
    tableCount,
    columnCount,
    relationshipCount,
    warningCount,
    isDesignPreview = false,
  }: Props = $props();
  const editor = useLayoutState();
</script>

<footer
  data-testid="status-bar"
  class="flex h-7 shrink-0 items-center gap-4 border-t bg-card px-3 font-mono text-[11px] text-muted-foreground"
>
  <span class="rounded border px-1.5 text-foreground">{dialect}</span>
  <span>{messages.statusTables(tableCount)}</span>
  <span class="hidden sm:inline">{messages.statusColumns(columnCount)}</span>
  <span class="hidden sm:inline">{messages.statusRelationships(relationshipCount)}</span>
  {#if isDesignPreview}
    <span class="hidden rounded bg-blueprint-soft px-1.5 text-blueprint md:inline">
      {messages.designPreviewBadge}
    </span>
  {/if}
  <button
    type="button"
    class="ml-auto flex items-center gap-1 text-warning hover:underline"
    onclick={() => editor.setRightPanelOpen(true)}
  >
    <TriangleAlertIcon aria-hidden="true" class="size-3" />
    {messages.statusWarnings(warningCount)}
  </button>
</footer>
