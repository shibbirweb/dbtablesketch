<script lang="ts">
  // The import dialog's first step: where the schema comes from (IM-14.1). Next reads it, and a
  // message says why when it cannot be read (IM-14.2). Nothing can change while it is being read.
  import type { Dialect } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import ImportChoice from "./import-choice.svelte";
  import type { ImportFlow, ImportSourceKind } from "./import-flow.svelte.ts";
  import SchemaHelp from "./schema-help.svelte";

  type Props = { flow: ImportFlow; diagramDialect: Dialect };

  let { flow, diagramDialect }: Props = $props();
  const labels = editorMessages.importDialog;

  const sourceChoices: { value: ImportSourceKind; label: string; detail: string }[] = [
    { value: "paste", label: labels.paste, detail: labels.pasteDetail },
    { value: "upload", label: labels.upload, detail: labels.uploadDetail },
  ];

  let fileInput = $state<HTMLInputElement | null>(null);

  function chooseFile(event: Event & { currentTarget: HTMLInputElement }) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) {
      void flow.chooseFile(file);
    }
  }
</script>

<fieldset class="grid shrink-0 gap-1.5 sm:grid-cols-2">
  <legend class="sr-only">{labels.stepNames.source}</legend>
  {#each sourceChoices as sourceChoice (sourceChoice.value)}
    <ImportChoice
      name="import-source"
      value={sourceChoice.value}
      label={sourceChoice.label}
      detail={sourceChoice.detail}
      isChosen={flow.sourceKind === sourceChoice.value}
      isDisabled={flow.isReading}
      onChoose={() => flow.chooseSource(sourceChoice.value)}
    />
  {/each}
</fieldset>
{#if flow.sourceKind === "paste"}
  <label class="flex min-h-40 flex-1 flex-col gap-1.5 text-sm">
    <span class="font-medium">{labels.pasteLabel}</span>
    <textarea
      class="min-h-0 flex-1 resize-none rounded-md border bg-background px-2.5 py-2 font-mono text-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      spellcheck="false"
      placeholder={labels.pastePlaceholder}
      readonly={flow.isReading}
      data-import-input
      bind:value={flow.pastedText}></textarea>
  </label>
{:else}
  <div class="flex min-w-0 items-center gap-2 text-sm">
    <Button
      variant="outline"
      size="sm"
      disabled={flow.isReading}
      data-import-input
      onclick={() => fileInput?.click()}
    >
      {labels.chooseFile}
    </Button>
    <input
      bind:this={fileInput}
      type="file"
      class="hidden"
      accept=".sql,.dbml,.rb,.json"
      tabindex="-1"
      aria-hidden="true"
      data-import-file-input
      onchange={chooseFile}
    />
    <span class="truncate text-muted-foreground" data-import-file-name>
      {flow.fileName ?? labels.noFileChosen}
    </span>
  </div>
{/if}
{#if flow.stepProblem !== null}
  <p class="shrink-0 text-sm whitespace-pre-line text-destructive" role="alert" data-import-problem>
    {flow.stepProblem}
  </p>
{/if}
<SchemaHelp {flow} {diagramDialect} />
