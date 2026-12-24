<script lang="ts">
  // The import dialog's last step: what Import will bring, with every warning and skipped
  // statement and its line (IM-04.1, IM-14.4), and where a file from GitHub was found.
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import type { ImportFlow } from "./import-flow.svelte.ts";
  import ImportGithubLocation from "./import-github-location.svelte";
  import ImportLog from "./import-log.svelte";

  type Props = { flow: ImportFlow };

  let { flow }: Props = $props();
  const labels = editorMessages.importDialog;

  const reading = $derived(flow.reading);
  const hasLog = $derived(reading !== null && reading.warnings.length + reading.skipped.length > 0);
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
    {#if hasLog}
      <ImportLog {reading} />
    {:else}
      <p class="text-sm text-muted-foreground">{labels.noLog}</p>
    {/if}
  </section>
{/if}
