<script lang="ts">
  // The import dialog's last step: what Import will bring, with every warning and skipped
  // statement and its line (IM-04.1, IM-14.4), and where a file from GitHub was found.
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import type { ImportFlow } from "./import-flow.svelte.ts";
  import ImportGithubLocation from "./import-github-location.svelte";

  type Props = { flow: ImportFlow };

  let { flow }: Props = $props();
  const labels = editorMessages.importDialog;

  const reading = $derived(flow.reading);
  const logEntries = $derived(
    reading
      ? [
          ...reading.warnings.map((warning, index) => ({
            key: `warning-${index}`,
            line: warning.line,
            text: warning.message,
            statement: null,
          })),
          ...reading.skipped.map((skipped, index) => ({
            key: `skipped-${index}`,
            line: skipped.line,
            text: null,
            statement: skipped.statement,
          })),
        ].sort((first, second) => (first.line ?? 0) - (second.line ?? 0))
      : [],
  );
</script>

<ImportGithubLocation {flow} />
{#if reading}
  <section aria-labelledby="import-contents-heading" class="flex min-h-40 flex-1 flex-col gap-2">
    <h3
      id="import-contents-heading"
      class="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
    >
      {labels.contentsHeading}
    </h3>
    <p class="text-sm" data-import-counts>{labels.counts(reading.stats)}</p>
    {#if !flow.canImport}
      <p class="text-sm text-muted-foreground">{labels.nothingToImport}</p>
    {/if}
    {#if logEntries.length > 0}
      <!-- A long log scrolls, so the keyboard can reach it. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        role="region"
        aria-label={labels.log}
        tabindex="0"
        class="min-h-0 overflow-y-auto rounded-md border bg-muted/40 p-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <ul class="flex flex-col gap-1" data-import-log>
          {#each logEntries as entry (entry.key)}
            <li class="flex min-w-0 items-baseline gap-2">
              {#if entry.line !== null}
                <span
                  class="shrink-0 rounded border bg-background px-1.5 py-0.5 font-mono text-xs text-muted-foreground"
                >
                  {labels.line(entry.line)}
                </span>
              {/if}
              {#if entry.statement !== null}
                <span class="min-w-0 truncate" title={entry.statement}>
                  {labels.skipped}<span class="font-mono text-xs">{entry.statement}</span>
                </span>
              {:else}
                <span class="min-w-0">{entry.text}</span>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {:else}
      <p class="text-sm text-muted-foreground">{labels.noLog}</p>
    {/if}
  </section>
{/if}
