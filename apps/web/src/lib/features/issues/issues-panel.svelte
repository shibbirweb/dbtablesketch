<script lang="ts">
  // The Issues panel on the right (11-ui-architecture.md, Editor layout; EX-12): warnings and
  // errors as they appear, each with a link to its table and, where there is an obvious one, a
  // one-click fix (add the primary key, add the index, link the foreign key).
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import WandSparklesIcon from "@lucide/svelte/icons/wand-sparkles";
  import XIcon from "@lucide/svelte/icons/x";

  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  import type { PanelIssue } from "./panel-issue.ts";

  let {
    issues,
    onLocateTable,
  }: { issues: PanelIssue[]; onLocateTable: (tableId: string) => void } = $props();

  const editor = useLayoutState();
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

  {#if issues.length === 0}
    <div class="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <CircleCheckIcon aria-hidden="true" class="size-6 text-blueprint" />
      <p class="text-sm text-muted-foreground">{messages.noIssues}</p>
    </div>
  {:else}
    <ul class="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2" aria-live="polite">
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
          <div class="mt-1.5 ml-5 flex flex-wrap items-center gap-1">
            {#if issue.fix}
              <button
                type="button"
                class="inline-flex items-center gap-1 rounded border border-blueprint/40 bg-blueprint-soft px-1.5 py-0.5 font-mono text-xs text-blueprint hover:border-blueprint"
                onclick={issue.fix.apply}
              >
                <WandSparklesIcon aria-hidden="true" class="size-3" />{issue.fix.label}
              </button>
            {/if}
            {#if issue.tableId}
              {@const tableId = issue.tableId}
              <button
                type="button"
                class="rounded px-1 font-mono text-xs text-blueprint hover:bg-blueprint-soft"
                aria-label={messages.showTableOnCanvas(issue.tableName ?? "")}
                onclick={() => onLocateTable(tableId)}
              >
                {messages.showOnCanvas}
              </button>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>
