<script lang="ts">
  // The Issues panel on the right (11-ui-architecture.md, Editor layout; EX-12): validation
  // warnings and errors, each one a link to its table on the canvas.
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import XIcon from "@lucide/svelte/icons/x";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import type { SampleIssue } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  let { issues }: { issues: SampleIssue[] } = $props();

  const editor = useEditorPreviewState();
</script>

<div class="flex h-full min-h-0 flex-col">
  <div class="flex h-10 shrink-0 items-center gap-2 border-b px-3">
    <h2 class="text-sm font-semibold">{messages.issues}</h2>
    <span class="rounded-full bg-muted px-1.5 font-mono text-[11px] text-muted-foreground">
      {issues.length}
    </span>
    <button
      type="button"
      class="ml-auto rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
      aria-label={messages.closeIssuesPanel}
      onclick={() => editor.setRightPanelOpen(false)}
    >
      <XIcon aria-hidden="true" class="size-4" />
    </button>
  </div>

  <ul class="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
    {#each issues as issue (issue.id)}
      <li class="rounded-md border bg-card p-2.5">
        <div class="flex gap-2">
          {#if issue.severity === "error"}
            <CircleAlertIcon
              role="img"
              aria-label={messages.errorSeverity}
              class="mt-0.5 size-3.5 shrink-0 text-destructive"
            />
          {:else}
            <TriangleAlertIcon
              role="img"
              aria-label={messages.warningSeverity}
              class="mt-0.5 size-3.5 shrink-0 text-warning"
            />
          {/if}
          <p class="text-[13px] leading-snug">{issue.message}</p>
        </div>
        <button
          type="button"
          class="mt-1.5 ml-5.5 rounded px-1 font-mono text-xs text-blueprint hover:bg-blueprint-soft"
          aria-label={messages.showTableOnCanvas(issue.tableId)}
          onclick={() => editor.locateTable(issue.tableId)}
        >
          {messages.showOnCanvas}
        </button>
      </li>
    {/each}
  </ul>
</div>
