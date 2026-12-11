<script lang="ts">
  // The Issues panel on the right (11-ui-architecture.md, Editor layout; EX-12): warnings and
  // errors as they appear, each with a link to its table and, where there is an obvious one, a
  // one-click fix (add the primary key, add the index, link the foreign key). With many issues
  // only the rows in view are in the page (PF-01.3, `issues-window.ts`).
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import WandSparklesIcon from "@lucide/svelte/icons/wand-sparkles";
  import XIcon from "@lucide/svelte/icons/x";
  import { onDestroy } from "svelte";

  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  import { estimatedIssueRowHeight, issueOffsets, issueWindow } from "./issues-window.ts";
  import type { PanelIssue } from "./panel-issue.ts";

  let {
    issues,
    onLocateTable,
  }: { issues: PanelIssue[]; onLocateTable: (tableId: string) => void } = $props();

  const editor = useLayoutState();

  // --- The virtual window (PF-01.3) ---

  let scroller = $state<HTMLUListElement | null>(null);
  let scrollTop = $state(0);
  let viewHeight = $state(0);
  /** Measured card heights by issue id; `heightsVersion` says when they changed. */
  // Not reactive itself: `heightsVersion` is.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const measuredHeights = new Map<string, number>();
  let heightsVersion = $state(0);
  /** The average height measured, the estimate for cards not drawn yet. */
  let typicalIssueHeight = estimatedIssueRowHeight;
  let measuredHeightTotal = 0;

  const offsets = $derived.by(() => {
    void heightsVersion;
    return issueOffsets(issues, (issue) => measuredHeights.get(issue.id) ?? typicalIssueHeight);
  });
  const drawn = $derived(issueWindow(offsets, scrollTop, viewHeight));
  const drawnIssues = $derived(issues.slice(drawn.start, drawn.end));

  const rowObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          let hasChanged = false;
          for (const entry of entries) {
            const element = entry.target as HTMLElement;
            const issueId = element.dataset.issueId;
            if (!issueId) {
              continue;
            }
            const height = element.getBoundingClientRect().height;
            // A hidden panel measures 0: keep the last real height.
            if (height === 0) {
              continue;
            }
            const previousHeight = measuredHeights.get(issueId);
            if (previousHeight !== height) {
              measuredHeightTotal += height - (previousHeight ?? 0);
              measuredHeights.set(issueId, height);
              hasChanged = true;
            }
          }
          if (hasChanged) {
            typicalIssueHeight = measuredHeightTotal / measuredHeights.size;
            heightsVersion += 1;
          }
        });

  onDestroy(() => rowObserver?.disconnect());

  /** Measures a drawn card (an attachment), so the cards not drawn keep the right space. */
  function measured(element: HTMLElement) {
    rowObserver?.observe(element);
    return () => rowObserver?.unobserve(element);
  }

  const viewObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => {
          if (scroller && scroller.clientHeight > 0) {
            viewHeight = scroller.clientHeight;
          }
        });

  $effect(() => {
    if (scroller) {
      if (scroller.clientHeight > 0) {
        viewHeight = scroller.clientHeight;
      }
      scrollTop = scroller.scrollTop;
      viewObserver?.observe(scroller);
      return () => viewObserver?.disconnect();
    }
  });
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
    <ul
      bind:this={scroller}
      class="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2"
      aria-live="polite"
      data-testid="issues-list"
      onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)}
    >
      {#if drawn.spaceAbove > 0}
        <li aria-hidden="true" style="height: {drawn.spaceAbove}px;"></li>
      {/if}
      {#each drawnIssues as issue (issue.id)}
        <li class="rounded-md border bg-card p-2.5" data-issue-id={issue.id} {@attach measured}>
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
      {#if drawn.spaceBelow > 0}
        <li aria-hidden="true" style="height: {drawn.spaceBelow}px;"></li>
      {/if}
    </ul>
  {/if}
</div>
