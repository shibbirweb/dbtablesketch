<script lang="ts">
  // The errors and notices under the code editor (CM-05.4): each with its line and column, and a
  // click puts the cursor there. Only the rows in view are on the page, since one mistake in a large
  // text can lead to thousands.
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import InfoIcon from "@lucide/svelte/icons/info";

  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";

  import type { CodeSync } from "./code-sync.svelte.ts";

  let { sync }: { sync: CodeSync } = $props();

  const rowHeight = 28;
  const mostRowsInView = 6;
  const extraRows = 4;
  let scrollTop = $state(0);
  const firstRow = $derived(Math.max(0, Math.floor(scrollTop / rowHeight) - extraRows));
  const rows = $derived(
    sync.diagnostics
      .slice(firstRow, firstRow + mostRowsInView + 2 * extraRows)
      .map((diagnostic, position) => ({
        ...diagnostic,
        row: firstRow + position,
        place: sync.placeOf(diagnostic.from),
      })),
  );
</script>

{#if sync.errorCount > 0}
  <p class="border-t px-3 py-1.5 text-xs text-muted-foreground">{codeModeMessages.schemaPaused}</p>
{/if}
{#if sync.diagnostics.length > 0}
  <div
    class="shrink-0 overflow-y-auto border-t"
    style:height="{Math.min(sync.diagnostics.length, mostRowsInView) * rowHeight}px"
    onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)}
  >
    <ul
      aria-label={codeModeMessages.problemList}
      data-testid="code-problems"
      class="relative"
      style:height="{sync.diagnostics.length * rowHeight}px"
    >
      {#each rows as problem (problem.row)}
        <li
          class="absolute inset-x-0"
          style:top="{problem.row * rowHeight}px"
          style:height="{rowHeight}px"
          data-code-problem={problem.severity}
        >
          <button
            type="button"
            class="flex h-full w-full items-center gap-2 px-3 text-left text-xs hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            title={problem.message}
            onclick={() => sync.goTo(problem.from)}
          >
            {#if problem.severity === "error"}
              <CircleAlertIcon aria-hidden="true" class="size-3.5 shrink-0 text-destructive" />
            {:else}
              <InfoIcon aria-hidden="true" class="size-3.5 shrink-0 text-warning" />
            {/if}
            <span class="sr-only">{codeModeMessages.severities[problem.severity]}</span>
            <span class="truncate" data-code-problem-text>
              <span class="font-mono text-muted-foreground"
                >{problem.place.line}:{problem.place.column}</span
              >
              {problem.message}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </div>
{/if}
{#if sync.readProblem !== null}
  <p role="status" class="border-t px-3 py-1.5 text-xs text-warning">{sync.readProblem}</p>
{/if}
