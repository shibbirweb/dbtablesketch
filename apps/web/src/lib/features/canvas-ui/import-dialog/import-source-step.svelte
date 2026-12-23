<script lang="ts">
  // The import dialog's first step: where the schema comes from (IM-14.1). Next reads it, and a
  // message says why when it cannot be read (IM-14.2). Nothing can change while it is being read;
  // while GitHub is asked for a file (IM-16) another address or source stops that.
  import type { Dialect } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { Input } from "@dbtablesketch/ui/components/ui/input/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import ImportChoice from "./import-choice.svelte";
  import type { ImportFlow } from "./import-flow.svelte.ts";
  import { importSourceKinds, type ImportSourceKind } from "./import-source.ts";
  import SchemaHelp from "./schema-help.svelte";

  type Props = { flow: ImportFlow; diagramDialect: Dialect };

  let { flow, diagramDialect }: Props = $props();
  const labels = editorMessages.importDialog;

  const sourceTexts: Record<ImportSourceKind, { label: string; detail: string }> = {
    paste: { label: labels.paste, detail: labels.pasteDetail },
    upload: { label: labels.upload, detail: labels.uploadDetail },
    github: { label: labels.github.name, detail: labels.github.detail },
  };

  const schemaFileLabels: Record<string, string> = labels.github.schemaFiles;

  let fileInput = $state<HTMLInputElement | null>(null);

  function chooseFile(event: Event & { currentTarget: HTMLInputElement }) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) {
      void flow.chooseFile(file);
    }
  }
</script>

<fieldset class="grid shrink-0 gap-1.5 sm:grid-cols-3">
  <legend class="sr-only">{labels.stepNames.source}</legend>
  {#each importSourceKinds as sourceKind (sourceKind)}
    <ImportChoice
      name="import-source"
      value={sourceKind}
      label={sourceTexts[sourceKind].label}
      detail={sourceTexts[sourceKind].detail}
      isChosen={flow.sourceKind === sourceKind}
      isDisabled={flow.isReading}
      onChoose={() => flow.chooseSource(sourceKind)}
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
{:else if flow.sourceKind === "github"}
  <div class="flex shrink-0 flex-col gap-1.5 text-sm">
    <label class="font-medium" for="import-github-address">{labels.github.addressLabel}</label>
    <Input
      id="import-github-address"
      type="text"
      inputmode="url"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      placeholder={labels.github.addressPlaceholder}
      aria-describedby="import-github-hint"
      readonly={flow.isReading}
      data-import-input
      bind:value={() => flow.githubAddress, (address) => flow.changeGithubAddress(address)}
    />
    <p id="import-github-hint" class="text-xs text-muted-foreground">{labels.github.addressHint}</p>
  </div>
  {#if flow.githubFiles.length > 0}
    <fieldset class="grid shrink-0 gap-1.5" data-import-github-files>
      <legend class="mb-1.5 text-sm font-medium">
        {labels.github.filesFound(flow.githubFiles.length)}
      </legend>
      {#each flow.githubFiles as { path } (path)}
        <ImportChoice
          name="import-github-file"
          value={path}
          label={path}
          detail={schemaFileLabels[path] ?? ""}
          isChosen={flow.githubPath === path}
          isDisabled={flow.isReading}
          onChoose={() => flow.pickGithubFile(path)}
        />
      {/each}
    </fieldset>
  {/if}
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
