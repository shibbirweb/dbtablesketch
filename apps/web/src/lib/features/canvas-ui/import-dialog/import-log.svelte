<script lang="ts">
  // The import log (IM-04.1): every warning and skipped statement of a reading with its line, in
  // line order. The import dialog's Review and a diagram opened from a link (PG-04.1) show it.
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import type { ImportReading } from "./import-source.ts";

  type Props = { reading: Pick<ImportReading, "warnings" | "skipped"> };

  let { reading }: Props = $props();
  const labels = editorMessages.importDialog;

  const logEntries = $derived(
    [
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
    ].sort((first, second) => (first.line ?? 0) - (second.line ?? 0)),
  );
</script>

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
